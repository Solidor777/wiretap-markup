import { test, expect } from '@playwright/test';
import { login } from './fixtures.js';
import { callTool, connectMcp } from './mcp.js';
import { startWiretapSidecar, stopWiretapSidecar } from './sidecar.js';
import { deleteRecordedScenes } from './scenes.js';
import { enableModules, recordWorldState, restoreWorldState, setSetting, useAgentEndpoint } from './worldState.js';
import { createHandMadeWalls, readWalls, setMapDeletes, viewedScene } from './walls.js';

/** @type {number} The longest wait inside an already-loaded page or on the loopback sidecar, in milliseconds. */
const POLL_MS = 1000;

/** @type {string} The selector of the Walls scene control. */
const WALLS_CONTROL = '#scene-controls button[data-control="walls"]';

/** @type {string} The selector of the Auto walls tool in the Walls control. */
const AUTO_WALLS_TOOL = '#scene-controls button[data-tool="autoWalls"]';

/** @type {string} The selector of the confirmation dialog. */
const DIALOG = '.wiretap-markup-auto-walls';

/** @type {string} The selector of the dialog's Place walls button. */
const PLACE_WALLS = DIALOG + ' button[data-action="yes"]';

/** @type {string} The selector of the dialog's Cancel button. */
const CANCEL = DIALOG + ' button[data-action="no"]';

/** @type {string} The tool name of the agent route. */
const AGENT_TOOL = 'wiretap-markup__map_auto_walls';

/** @type {number} The scene rectangle width of the test scene, in scene px. */
const SCENE_WIDTH = 1000;

/** @type {number} The scene rectangle height of the test scene, in scene px. */
const SCENE_HEIGHT = 800;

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

/** @type {string | null} The scene the GM page viewed before the running test; null when none. */
let viewedBefore = null;

/** @typedef {import('./walls.js').TestScene} TestScene */
/** @typedef {import('./walls.js').WallRow} WallRow */

/**
 * Keep the walls flagged as auto walls.
 * @param {WallRow[]} walls - The walls of a scene.
 * @returns {WallRow[]} The walls whose flag marks them as placed by auto walls.
 */
function autoWallsOf(walls) {
   return walls.filter((wall) => wall.flag?.source === 'auto');
}

/**
 * Wait for the confirmation dialog, check its text, click one button and return the call's result.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {Promise<unknown>} pending - The call that waits on the dialog.
 * @param {string} selector - The selector of the button to click.
 * @returns {Promise<unknown>} What the pending call resolves to.
 */
async function answerDialog(page, pending, selector) {
   // A failed assertion below must not leave the call unanswered, so a rejection is observed here and the dialog is
   // cancelled in the finally block.
   pending.catch(() => undefined);
   /** @type {boolean} True once the click starts, so the finally block never answers twice. */
   let clicked = false;
   try {
      await expect(page.locator(DIALOG)).toBeVisible({ timeout: POLL_MS });
      clicked = true;
      await page.locator(selector).click({ timeout: POLL_MS });
      return await pending;
   } finally {
      if (!clicked) {
         // The test's own error is the reported failure, so a failing clean-up here must not replace it.
         try {
            if ((await page.locator(DIALOG).count()) > 0) {
               await page.locator(CANCEL).click({ timeout: POLL_MS });
            }
            await pending.catch(() => undefined);
         } catch {
            // The dialog is already gone or the page is closed; there is nothing left to answer.
         }
      }
   }
}

/**
 * Start the macro API call in the page without waiting for it.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {object} options - The options of `autoWalls`.
 * @returns {Promise<object | null>} The result of the macro call.
 */
function startMacro(page, options) {
   return page.evaluate((given) => game.modules.get('wiretap-markup').api.autoWalls(given), options);
}

/**
 * Pause the render loop of the drawn canvas, which otherwise holds the page's main thread for over 1,000 ms per
 * click; the dialog and the wall writes do not use the render loop, and the afterEach restarts it.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {Promise<void>} Resolves once the loop is paused.
 */
async function pauseRenderLoop(page) {
   await page.evaluate(() => canvas.app.ticker.stop());
}

/**
 * Add one run through map_edit and write it with map_commit, so the scene holds one wall flagged with a run.
 * @param {TestScene} scene - The test scene.
 * @returns {Promise<void>} Resolves once the commit wrote the wall.
 */
async function commitOneWall(scene) {
   /** @type {Awaited<ReturnType<typeof callTool>>} The edit result. */
   const edit = await callTool(client, 'wiretap-markup__map_edit', {
      scene: scene.id,
      ops: [
         {
            op: 'add',
            points: [
               scene.sceneX + 100,
               scene.sceneY + 100,
               scene.sceneX + 200,
               scene.sceneY + 100,
            ],
         },
      ],
   });
   expect(edit.isError, edit.text).toBe(false);
   /** @type {Awaited<ReturnType<typeof callTool>>} The commit result. */
   const commit = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
   expect(commit.isError, commit.text).toBe(false);
}

test.describe('wiretap-markup auto walls', () => {
   test.beforeEach(async ({ page }) => {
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
      await setMapDeletes(page, 'allow');
      viewedBefore = await page.evaluate(() => game.scenes.viewed?.id ?? null);
      client = await connectMcp();
      await expect
         .poll(async () => (await client.listTools()).tools.map((tool) => tool.name), { timeout: POLL_MS })
         .toContain(AGENT_TOOL);
   });

   test.afterEach(async ({ page }) => {
      // Each step runs even when an earlier one throws, so the shared world never keeps prefixed scenes.
      try {
         await client?.close();
      } finally {
         client = undefined;
         try {
            // The render loop may have been stopped by a test; the canvas then returns to the scene viewed before.
            await page.evaluate(
               (before) => {
                  canvas.app?.ticker.start();
                  return before === null ? game.scenes.viewed?.unview() : game.scenes.get(before)?.view();
               },
               viewedBefore,
            );
         } finally {
            try {
               await deleteRecordedScenes(page);
            } finally {
               await restoreWorldState(page);
            }
         }
      }
   });

   test('the Auto walls button places auto walls after Place walls and keeps a hand-made wall', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Button');
      await createHandMadeWalls(page, scene.id, 1, [scene.levelId]);
      await pauseRenderLoop(page);
      await page.locator(WALLS_CONTROL).click({ timeout: POLL_MS });
      await page.locator(AUTO_WALLS_TOOL).click({ timeout: POLL_MS });
      await expect(page.locator(DIALOG)).toBeVisible({ timeout: POLL_MS });
      /** @type {string} The dialog's visible text. */
      const dialogText = await page.locator(DIALOG).innerText({ timeout: POLL_MS });
      expect(dialogText).toContain('Wiretap Markup E2E Auto Button');
      expect(dialogText).toContain('walls will be placed.');
      expect(dialogText).not.toContain('doors');
      expect(dialogText).toContain('Other walls stay as they are.');
      await page.locator(PLACE_WALLS).click({ timeout: POLL_MS });
      await expect
         .poll(async () => autoWallsOf(await readWalls(page, scene.id)).length, { timeout: POLL_MS })
         .toBeGreaterThan(0);
      /** @type {WallRow[]} The walls now on the scene. */
      const walls = await readWalls(page, scene.id);
      expect(walls.filter((wall) => wall.flag === undefined)).toHaveLength(1);
      for (const wall of autoWallsOf(walls)) {
         expect(wall.c[0]).toBeGreaterThanOrEqual(scene.sceneX);
         expect(wall.c[2]).toBeGreaterThanOrEqual(scene.sceneX);
         expect(wall.c[0]).toBeLessThanOrEqual(scene.sceneX + SCENE_WIDTH);
         expect(wall.c[2]).toBeLessThanOrEqual(scene.sceneX + SCENE_WIDTH);
         expect(wall.c[1]).toBeGreaterThanOrEqual(scene.sceneY);
         expect(wall.c[3]).toBeGreaterThanOrEqual(scene.sceneY);
         expect(wall.c[1]).toBeLessThanOrEqual(scene.sceneY + SCENE_HEIGHT);
         expect(wall.c[3]).toBeLessThanOrEqual(scene.sceneY + SCENE_HEIGHT);
      }
   });

   test('Cancel in the button dialog places nothing', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Button Cancel');
      await pauseRenderLoop(page);
      await page.locator(WALLS_CONTROL).click({ timeout: POLL_MS });
      await page.locator(AUTO_WALLS_TOOL).click({ timeout: POLL_MS });
      await expect(page.locator(DIALOG)).toBeVisible({ timeout: POLL_MS });
      await page.locator(CANCEL).click({ timeout: POLL_MS });
      await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: POLL_MS });
      expect(await readWalls(page, scene.id)).toHaveLength(0);
   });

   test('the macro API places walls after Place walls and a second run replaces only auto walls', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Macro', 1);
      await commitOneWall(scene);
      await createHandMadeWalls(page, scene.id, 1, [scene.levelId]);
      await pauseRenderLoop(page);
      /** @type {{ placed: number, replaced: number, gaps: number }} The first run. */
      const first = await answerDialog(page, startMacro(page, { sceneId: scene.id }), PLACE_WALLS);
      expect(first).toEqual({
         placed: first.placed,
         replaced: 0,
         gaps: 1,
      });
      expect(first.placed).toBeGreaterThan(0);
      await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: POLL_MS });
      /** @type {{ placed: number, replaced: number }} The second run. */
      const second = await answerDialog(page, startMacro(page, { sceneId: scene.id }), PLACE_WALLS);
      expect(second).toMatchObject({
         placed: first.placed,
         replaced: first.placed,
      });
      /** @type {WallRow[]} The walls now on the scene. */
      const walls = await readWalls(page, scene.id);
      expect(autoWallsOf(walls)).toHaveLength(first.placed);
      expect(walls.filter((wall) => wall.flag?.run === 'r1' && wall.flag.source === undefined)).toHaveLength(1);
      expect(walls.filter((wall) => wall.flag === undefined)).toHaveLength(1);
      // Auto walls count toward the commit's ask about other walls, so it needs the user's word; it deletes only its
      // own wall.
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit after the auto walls. */
      const commit = await callTool(client, 'wiretap-markup__map_commit', {
         scene: scene.id,
         userAsked: true,
      });
      expect(commit.isError, commit.text).toBe(false);
      expect(commit.json.deleted).toBe(1);
      expect(autoWallsOf(await readWalls(page, scene.id))).toHaveLength(first.placed);
   });

   test('the macro API with the dialog returns null on Cancel', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Macro Cancel');
      await pauseRenderLoop(page);
      expect(await answerDialog(page, startMacro(page, { sceneId: scene.id }), CANCEL)).toBeNull();
      expect(await readWalls(page, scene.id)).toHaveLength(0);
   });

   test('map_auto_walls shows the dialog and returns the summary after Place walls', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Agent');
      await pauseRenderLoop(page);
      /** @type {Awaited<ReturnType<typeof callTool>>} The agent call's result. */
      const result = await answerDialog(
         page,
         callTool(client, AGENT_TOOL, {
            scene: scene.id,
            timeoutMs: 60000,
         }),
         PLACE_WALLS,
      );
      expect(result.isError, result.text).toBe(false);
      expect(result.json).toEqual({
         placed: result.json.placed,
         replaced: 0,
         gaps: 1,
      });
      expect(result.json.placed).toBeGreaterThan(0);
      expect(autoWallsOf(await readWalls(page, scene.id))).toHaveLength(result.json.placed);
   });

   test('map_auto_walls returns cancelled on Cancel and writes nothing', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Agent Cancel');
      await pauseRenderLoop(page);
      /** @type {Awaited<ReturnType<typeof callTool>>} The agent call's result. */
      const result = await answerDialog(
         page,
         callTool(client, AGENT_TOOL, {
            scene: scene.id,
            timeoutMs: 60000,
         }),
         CANCEL,
      );
      expect(result.isError, result.text).toBe(false);
      expect(result.json).toEqual({ cancelled: true });
      expect(await readWalls(page, scene.id)).toHaveLength(0);
   });

   test('under Always deny map_auto_walls keeps the earlier auto walls and names the problem', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Auto Deny');
      await pauseRenderLoop(page);
      /** @type {{ placed: number }} The first run, through the macro. */
      const first = await answerDialog(page, startMacro(page, { sceneId: scene.id }), PLACE_WALLS);
      expect(first.placed).toBeGreaterThan(0);
      await expect(page.locator(DIALOG)).toHaveCount(0, { timeout: POLL_MS });
      await setMapDeletes(page, 'deny');
      /** @type {Awaited<ReturnType<typeof callTool>>} The agent call, whose delete is refused. */
      const result = await answerDialog(
         page,
         callTool(client, AGENT_TOOL, {
            scene: scene.id,
            timeoutMs: 60000,
         }),
         PLACE_WALLS,
      );
      expect(result.isError, result.text).toBe(false);
      expect(result.json).toMatchObject({
         placed: first.placed,
         replaced: 0,
      });
      expect(result.json.deleteError).toContain('mapDeletes');
      expect(result.json.note).toContain('earlier auto walls');
      expect(autoWallsOf(await readWalls(page, scene.id))).toHaveLength(2 * first.placed);
   });
});
