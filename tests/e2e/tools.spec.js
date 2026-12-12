import { test, expect } from '@playwright/test';
import { login } from './fixtures.js';
import { callTool, connectMcp, pngSize } from './mcp.js';
import { startWiretapSidecar, stopWiretapSidecar } from './sidecar.js';
import { E2E_SCENE_PREFIX, createTestScene, deleteRecordedScenes } from './scenes.js';
import { enableModules, recordWorldState, restoreWorldState, setSetting, useAgentEndpoint } from './worldState.js';

/** @type {number} The longest wait inside an already-loaded page or on the loopback sidecar, in milliseconds. */
const POLL_MS = 1000;

/** @type {import('node:child_process').ChildProcess | undefined} Wiretap's e2e sidecar of this spec file. */
let sidecar;
test.beforeAll(async () => {
   sidecar = await startWiretapSidecar();
});
test.afterAll(async () => {
   await stopWiretapSidecar(sidecar);
});

/** @type {import('@modelcontextprotocol/sdk/client/index.js').Client | undefined} The running test's MCP client. */
let client;

/** @type {string[]} The page console lines of the running test, collected from before the modules are enabled. */
let consoleLines = [];

test.describe('wiretap-markup tools', () => {
   test.beforeEach(async ({ page }) => {
      consoleLines = [];
      page.on('console', (message) => consoleLines.push(message.text()));
      await login(page);
      // A run that died mid-test left its prior values recorded; put them back first.
      await restoreWorldState(page);
      await recordWorldState(page);
      expect(
         await page.evaluate(() => game.modules.get('wiretap-markup') !== undefined),
         "Foundry started before wiretap-markup's module.json existed; restart Foundry once",
      ).toBe(true);
      await enableModules(page);
      await setSetting(page, 'wiretap', 'allowedPluginModules', 'wiretap-markup');
      await useAgentEndpoint(page);
      client = await connectMcp();
      await expect
         .poll(async () => (await client.listTools()).tools.map((tool) => tool.name), { timeout: POLL_MS })
         .toContain('wiretap-markup__map_edit');
   });

   test.afterEach(async ({ page }) => {
      try {
         await client?.close();
         client = undefined;
         await deleteRecordedScenes(page);
      } finally {
         await restoreWorldState(page);
      }
   });

   test('registers the markup tools through the hook with only the size warning of map_edit', async () => {
      /** @type {string[]} The tool names the session lists. */
      const names = (await client.listTools()).tools.map((tool) => tool.name);
      expect(names).toEqual(expect.arrayContaining([
         'wiretap-markup__map_view',
         'wiretap-markup__map_edit',
         'wiretap-markup__map_commit',
         'wiretap-markup__map_auto_walls',
      ]));
      expect(names).not.toContain('wiretap-markup__map_draft');
      /** @type {string[]} The registry's warning lines about this module's tools. */
      const warnings = consoleLines.filter((line) => line.includes('registry warning for "wiretap-markup__'));
      // The map_edit description names every operation, which takes the definition past the size guideline.
      expect(warnings).toEqual([
         expect.stringMatching(
            /"wiretap-markup__map_edit": listed definition is \d+ bytes, over the 800-byte guideline/,
         ),
      ]);
   });

   test('map_edit adds a run and map_view returns one lattice PNG of the padded scene', async ({ page }) => {
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'View' });
      /** @type {Awaited<ReturnType<typeof callTool>>} The edit result. */
      const edit = await callTool(client, 'wiretap-markup__map_edit', {
         scene: scene.id,
         ops: [
            {
               op: 'add',
               points: [
                  scene.sceneX + 100,
                  scene.sceneY + 100,
                  scene.sceneX + 900,
                  scene.sceneY + 100,
               ],
            },
         ],
      });
      expect(edit.json).toEqual({
         applied: 1,
         created: ['r1'],
         runs: 1,
         openings: 0,
         links: 0,
      });
      /** @type {Awaited<ReturnType<typeof callTool>>} The whole-scene view. */
      const view = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id });
      expect(view.json).toMatchObject({
         region: [
            scene.sceneX,
            scene.sceneY,
            1000,
            800,
         ],
         overlays: [],
      });
      expect(view.images).toHaveLength(1);
      expect(view.images[0].mimeType).toBe('image/png');
      /** @type {{ width: number, height: number }} The returned image size. */
      const size = pngSize(view.images[0].data);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1280);
      /** @type {Awaited<ReturnType<typeof callTool>>} The north-west quarter without an overlay. */
      const quarter = await callTool(client, 'wiretap-markup__map_view', {
         scene: scene.id,
         area: 'nw',
         overlay: 'none',
      });
      expect(quarter.json.region).toEqual([
         scene.sceneX,
         scene.sceneY,
         550,
         450,
      ]);
   });

   test('map_check lists the unknown opening of the draft and the window style, then none after it is set', async ({
      page,
   }) => {
      await setSetting(page, 'wiretap-markup', 'windowStyle', 'mixed');
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Check' });
      await callTool(client, 'wiretap-markup__map_edit', {
         scene: scene.id,
         ops: [
            {
               op: 'add',
               points: [
                  scene.sceneX + 100,
                  scene.sceneY + 100,
                  scene.sceneX + 900,
                  scene.sceneY + 100,
               ],
            },
            {
               op: 'opening',
               id: 'r1',
               points: [
                  scene.sceneX + 300,
                  scene.sceneY + 100,
                  scene.sceneX + 340,
                  scene.sceneY + 100,
               ],
            },
         ],
      });
      /** @type {Awaited<ReturnType<typeof callTool>>} The first check. */
      const first = await callTool(client, 'wiretap-markup__map_check', { scene: scene.id });
      expect(first.json.windowStyle).toBe('mixed');
      expect(first.json.counts.unknown).toBe(1);
      expect(first.json.issues[0]).toEqual([
         'unknown',
         'o1',
      ]);
      await callTool(client, 'wiretap-markup__map_edit', {
         scene: scene.id,
         ops: [{
            op: 'set',
            id: 'o1',
            kind: 'door',
         }],
      });
      /** @type {Awaited<ReturnType<typeof callTool>>} The check after the opening is a door. */
      const second = await callTool(client, 'wiretap-markup__map_check', { scene: scene.id });
      expect(second.json.counts.unknown).toBe(0);
   });

   test('lists the markup guide skill and reads it through read_skill', async () => {
      /** @type {string} The full name Wiretap gives the guide skill. */
      const name = 'wiretap-markup__markup';
      await expect
         .poll(
            async () => {
               /** @type {Awaited<ReturnType<typeof callTool>>} The skill listing. */
               const listing = await callTool(client, 'read_skill', {});
               return (listing.json?.skills ?? []).find((entry) => entry[0] === name);
            },
            { timeout: POLL_MS },
         )
         .toEqual([
            name,
            expect.stringMatching(/^Use when the user wants walls, doors or windows marked up/),
         ]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The guide's SKILL.md. */
      const guide = await callTool(client, 'read_skill', { name });
      expect(guide.isError).toBe(false);
      expect(guide.text).toContain(`name: ${name}`);
      /** @type {Awaited<ReturnType<typeof callTool>>} The guide's reference file. */
      const reference = await callTool(client, 'read_skill', {
         name,
         file: 'reference.md',
      });
      expect(reference.isError).toBe(false);
      expect(reference.text).toContain('map_check');
   });

   test('map_view refuses a scene level with no background', async ({ page }) => {
      /** @type {Awaited<ReturnType<typeof createTestScene>>} A scene whose level has no background. */
      const scene = await createTestScene(page, {
         name: E2E_SCENE_PREFIX + 'Bare',
         background: null,
      });
      /** @type {Awaited<ReturnType<typeof callTool>>} The refused view. */
      const view = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id });
      expect(view.isError).toBe(true);
      expect(view.text).toContain('NO_BACKGROUND');
   });
});
