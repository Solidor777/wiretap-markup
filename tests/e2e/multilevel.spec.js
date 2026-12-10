import { test, expect } from '@playwright/test';
import { login } from './fixtures.js';
import { callTool, connectMcp, pngSize } from './mcp.js';
import { startWiretapSidecar, stopWiretapSidecar } from './sidecar.js';
import { E2E_SCENE_PREFIX, createTestScene, deleteRecordedScenes } from './scenes.js';
import { createHandMadeRegion, createHandMadeWalls, readRegions, readWalls, setMapDeletes } from './walls.js';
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

/**
 * @typedef {object} TwoLevelScene
 * @property {string} id - The scene id.
 * @property {string} ground - The id of the first level.
 * @property {string} upper - The id of the second level.
 * @property {number} sx - The canvas x of the scene rectangle.
 * @property {number} sy - The canvas y of the scene rectangle.
 */

/**
 * Create a prefixed two-level scene with the test map on both levels. It is not viewed on the canvas.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} label - The scene name suffix.
 * @returns {Promise<TwoLevelScene>} The scene id, its two level ids and the position of its rectangle.
 */
async function twoLevelScene(page, label) {
   /** @type {Awaited<ReturnType<typeof createTestScene>>} The new scene. */
   const scene = await createTestScene(page, {
      name: E2E_SCENE_PREFIX + label,
      extraLevels: 1,
      backgroundOnEveryLevel: true,
   });
   return {
      id: scene.id,
      ground: scene.levelIds[0],
      upper: scene.levelIds[1],
      sx: scene.sceneX,
      sy: scene.sceneY,
   };
}

/**
 * Apply edit ops to the draft of one level and check that the edit succeeded.
 * @param {TwoLevelScene} scene - The test scene.
 * @param {string} level - The id of the level whose draft is edited.
 * @param {object[]} ops - The `map_edit` operations, applied in order.
 * @returns {Promise<Awaited<ReturnType<typeof callTool>>>} The edit result.
 */
async function editDraft(scene, level, ops) {
   /** @type {Awaited<ReturnType<typeof callTool>>} The edit result. */
   const edit = await callTool(client, 'wiretap-markup__map_edit', {
      scene: scene.id,
      level,
      ops,
   });
   expect(edit.isError, edit.text).toBe(false);
   return edit;
}

/**
 * Commit the draft of one level and check that the commit succeeded.
 * @param {TwoLevelScene} scene - The test scene.
 * @param {string} level - The id of the level whose draft is committed.
 * @returns {Promise<Awaited<ReturnType<typeof callTool>>>} The commit result.
 */
async function commitDraft(scene, level) {
   /** @type {Awaited<ReturnType<typeof callTool>>} The commit result. */
   const commit = await callTool(client, 'wiretap-markup__map_commit', {
      scene: scene.id,
      level,
   });
   expect(commit.isError, commit.text).toBe(false);
   return commit;
}

/**
 * The points of a square stairs outline, 100 px a side, with its top-left corner at the given offset in the scene.
 * @param {TwoLevelScene} scene - The test scene.
 * @param {number} left - The x offset of the outline from the scene rectangle.
 * @param {number} top - The y offset of the outline from the scene rectangle.
 * @returns {number[]} The four corners as a flat list of scene coordinates.
 */
function squareOutline(scene, left, top) {
   return [
      scene.sx + left,
      scene.sy + top,
      scene.sx + left + 100,
      scene.sy + top,
      scene.sx + left + 100,
      scene.sy + top + 100,
      scene.sx + left,
      scene.sy + top + 100,
   ];
}

test.describe('wiretap-markup multi-level maps', () => {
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

   test('stairs and a ladder commit as change-level regions on both levels', async ({ page }) => {
      /** @type {TwoLevelScene} The test scene. */
      const scene = await twoLevelScene(page, 'Links');
      /** @type {number[]} The stairs outline. */
      const stairs = squareOutline(scene, 200, 300);
      /** @type {number[]} The ladder outline, a triangle. */
      const ladder = [
         scene.sx + 500,
         scene.sy + 300,
         scene.sx + 550,
         scene.sy + 300,
         scene.sx + 550,
         scene.sy + 350,
      ];
      /** @type {Awaited<ReturnType<typeof callTool>>} The edit result. */
      const edit = await editDraft(scene, scene.ground, [
         {
            op: 'add',
            points: [
               scene.sx + 100,
               scene.sy + 100,
               scene.sx + 900,
               scene.sy + 100,
            ],
         },
         {
            op: 'link',
            points: stairs,
            levels: [
               scene.ground,
               scene.upper,
            ],
         },
         {
            op: 'link',
            points: ladder,
            levels: [
               scene.ground,
               scene.upper,
            ],
            kind: 'ladder',
         },
      ]);
      expect(edit.json.created).toEqual([
         'r1',
         'k1',
         'k2',
      ]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit result. */
      const commit = await commitDraft(scene, scene.ground);
      expect(commit.json).toMatchObject({
         created: 1,
         regionsCreated: 2,
      });
      /** @type {Awaited<ReturnType<typeof readRegions>>} The regions the commit wrote. */
      const regions = await readRegions(page, scene.id);
      expect(regions).toHaveLength(2);
      /** @type {string[]} Both level ids, sorted as `readRegions` sorts them. */
      const bothLevels = [
         scene.ground,
         scene.upper,
      ].sort();
      /** @type {typeof regions[number] | undefined} The region of link k1, the stairs. */
      const stairsRegion = regions.find((region) => region.flag?.link === 'k1');
      /** @type {typeof regions[number] | undefined} The region of link k2, the ladder. */
      const ladderRegion = regions.find((region) => region.flag?.link === 'k2');
      expect(stairsRegion?.flag).toEqual({
         home: scene.ground,
         link: 'k1',
      });
      expect(stairsRegion.levels).toEqual(bothLevels);
      expect(stairsRegion.shapes[0]).toMatchObject({
         type: 'polygon',
         points: stairs,
      });
      expect(stairsRegion.behaviors).toEqual([
         {
            type: 'changeLevel',
            movementActions: ['walk'],
         },
      ]);
      expect(ladderRegion?.flag).toEqual({
         home: scene.ground,
         link: 'k2',
      });
      expect(ladderRegion.levels).toEqual(bothLevels);
      expect(ladderRegion.shapes[0]).toMatchObject({
         type: 'polygon',
         points: ladder,
      });
      expect(ladderRegion.behaviors).toEqual([
         {
            type: 'changeLevel',
            movementActions: ['climb'],
         },
      ]);
   });

   test('a run marked for both levels is committed once with both levels', async ({ page }) => {
      /** @type {TwoLevelScene} The test scene. */
      const scene = await twoLevelScene(page, 'Shared');
      await editDraft(scene, scene.ground, [
         {
            op: 'add',
            points: [
               scene.sx + 100,
               scene.sy + 100,
               scene.sx + 900,
               scene.sy + 100,
            ],
         },
         {
            op: 'set',
            id: 'r1',
            levels: [
               scene.ground,
               scene.upper,
            ],
         },
         {
            op: 'add',
            points: [
               scene.sx + 100,
               scene.sy + 700,
               scene.sx + 900,
               scene.sy + 700,
            ],
         },
         {
            op: 'set',
            id: 'r2',
            levels: ['all'],
         },
      ]);
      await commitDraft(scene, scene.ground);
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls the commit wrote. */
      const walls = await readWalls(page, scene.id);
      /** @type {typeof walls} The walls of the run marked for both levels. */
      const bothWalls = walls.filter((wall) => wall.flag?.run === 'r1');
      expect(bothWalls).toHaveLength(1);
      expect(bothWalls[0].levels).toEqual([
         scene.ground,
         scene.upper,
      ].sort());
      expect(bothWalls[0].flag.home).toBe(scene.ground);
      /** @type {typeof walls} The walls of the run marked for every level. */
      const everyWalls = walls.filter((wall) => wall.flag?.run === 'r2');
      expect(everyWalls).toHaveLength(1);
      expect(everyWalls[0].levels).toEqual([]);
      expect(everyWalls[0].flag.home).toBe(scene.ground);
   });

   test('a re-commit replaces only the tool\'s own walls and regions', async ({ page }) => {
      /** @type {TwoLevelScene} The test scene. */
      const scene = await twoLevelScene(page, 'Recommit');
      await setMapDeletes(page, 'allow');
      await createHandMadeWalls(page, scene.id, 1, [
         scene.ground,
         scene.upper,
      ]);
      /** @type {string} The id of the hand-made region. */
      const handRegion = await createHandMadeRegion(page, scene.id, [
         scene.ground,
         scene.upper,
      ]);
      /** @type {string} The id of the hand-made wall. */
      const handWall = (await readWalls(page, scene.id))[0].id;
      await editDraft(scene, scene.upper, [
         {
            op: 'add',
            points: [
               scene.sx + 100,
               scene.sy + 700,
               scene.sx + 900,
               scene.sy + 700,
            ],
         },
         {
            op: 'link',
            points: squareOutline(scene, 600, 300),
            levels: [
               scene.upper,
               scene.ground,
            ],
         },
      ]);
      await commitDraft(scene, scene.upper);
      await editDraft(scene, scene.ground, [
         {
            op: 'add',
            points: [
               scene.sx + 100,
               scene.sy + 100,
               scene.sx + 900,
               scene.sy + 100,
            ],
         },
         {
            op: 'set',
            id: 'r1',
            levels: [
               scene.ground,
               scene.upper,
            ],
         },
         {
            op: 'link',
            points: squareOutline(scene, 200, 300),
            levels: [
               scene.ground,
               scene.upper,
            ],
         },
      ]);
      await commitDraft(scene, scene.ground);
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls before the re-commit. */
      const wallsBefore = await readWalls(page, scene.id);
      /** @type {Awaited<ReturnType<typeof readRegions>>} The regions before the re-commit. */
      const regionsBefore = await readRegions(page, scene.id);
      /** @type {string[]} The ids of the ground-home walls before the re-commit. */
      const groundWallsBefore = wallsBefore
         .filter((wall) => wall.flag?.home === scene.ground)
         .map((wall) => wall.id);
      /** @type {string[]} The ids of the ground-home regions before the re-commit. */
      const groundRegionsBefore = regionsBefore
         .filter((region) => region.flag?.home === scene.ground)
         .map((region) => region.id);
      /** @type {string[]} The ids of the upper-home walls. */
      const upperWalls = wallsBefore.filter((wall) => wall.flag?.home === scene.upper).map((wall) => wall.id);
      /** @type {string[]} The ids of the upper-home regions. */
      const upperRegions = regionsBefore
         .filter((region) => region.flag?.home === scene.upper)
         .map((region) => region.id);
      expect(groundWallsBefore).toHaveLength(1);
      expect(groundRegionsBefore).toHaveLength(1);
      expect(upperWalls).toHaveLength(1);
      expect(upperRegions).toHaveLength(1);
      await editDraft(scene, scene.ground, [
         {
            op: 'move',
            id: 'r1',
            at: 0,
            points: [
               scene.sx + 110,
               scene.sy + 100,
            ],
         },
      ]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The re-commit result. */
      const recommit = await commitDraft(scene, scene.ground);
      expect(recommit.json).toMatchObject({
         deleted: 1,
         regionsDeleted: 1,
      });
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls after the re-commit. */
      const wallsAfter = await readWalls(page, scene.id);
      /** @type {Awaited<ReturnType<typeof readRegions>>} The regions after the re-commit. */
      const regionsAfter = await readRegions(page, scene.id);
      /** @type {string[]} The ids of the ground-home walls after the re-commit. */
      const groundWallsAfter = wallsAfter
         .filter((wall) => wall.flag?.home === scene.ground)
         .map((wall) => wall.id);
      /** @type {string[]} The ids of the ground-home regions after the re-commit. */
      const groundRegionsAfter = regionsAfter
         .filter((region) => region.flag?.home === scene.ground)
         .map((region) => region.id);
      expect(groundWallsAfter).toHaveLength(1);
      expect(groundRegionsAfter).toHaveLength(1);
      expect(groundWallsAfter.filter((id) => groundWallsBefore.includes(id))).toEqual([]);
      expect(groundRegionsAfter.filter((id) => groundRegionsBefore.includes(id))).toEqual([]);
      /** @type {string[]} The ids of every wall after the re-commit. */
      const wallIds = wallsAfter.map((wall) => wall.id);
      /** @type {string[]} The ids of every region after the re-commit. */
      const regionIds = regionsAfter.map((region) => region.id);
      expect(wallIds).toEqual(expect.arrayContaining([
         ...upperWalls,
         handWall,
      ]));
      expect(regionIds).toEqual(expect.arrayContaining([
         ...upperRegions,
         handRegion,
      ]));
   });

   test('map_view draws the draft through core and returns one PNG', async ({ page }) => {
      /** @type {TwoLevelScene} The test scene. */
      const scene = await twoLevelScene(page, 'View');
      await editDraft(scene, scene.ground, [
         {
            op: 'add',
            points: [
               scene.sx + 100,
               scene.sy + 100,
               scene.sx + 900,
               scene.sy + 100,
            ],
         },
         {
            op: 'link',
            points: squareOutline(scene, 200, 300),
            levels: [
               scene.ground,
               scene.upper,
            ],
         },
      ]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The view of the draft. */
      const view = await callTool(client, 'wiretap-markup__map_view', {
         scene: scene.id,
         level: scene.ground,
      });
      expect(view.isError, view.text).toBe(false);
      expect(view.images).toHaveLength(1);
      expect(view.images[0].mimeType).toBe('image/png');
      /** @type {{ width: number, height: number }} The returned image size. */
      const size = pngSize(view.images[0].data);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1280);
      expect(view.json).toMatchObject({
         scene: scene.id,
         level: scene.ground,
         overlays: [],
         region: [
            scene.sx,
            scene.sy,
            1000,
            800,
         ],
      });
      await commitDraft(scene, scene.ground);
      /** @type {Awaited<ReturnType<typeof callTool>>} The view of the committed walls. */
      const wallsView = await callTool(client, 'wiretap-markup__map_view', {
         scene: scene.id,
         level: scene.ground,
         overlay: 'walls',
      });
      expect(wallsView.isError, wallsView.text).toBe(false);
      expect(wallsView.json.overlays).toEqual(['walls']);
      expect((await readWalls(page, scene.id)).map((wall) => wall.id)).toContain(wallsView.json.legend?.w1);
   });
});
