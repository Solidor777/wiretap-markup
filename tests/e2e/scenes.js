/**
 * Page-side creation, viewing and removal of the e2e scenes. Every scene id goes to the running record
 * `test/state/scenes.json` (gitignored, overwritten, never deleted) right after the scene is created, so a killed run
 * can be swept. Every scene is named with `E2E_SCENE_PREFIX`; the removal functions delete nothing else and only in a
 * world whose id starts with `test-`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './paths.js';

/** @type {string} The name prefix of every scene the e2e creates. */
export const E2E_SCENE_PREFIX = 'Wiretap Markup E2E ';

/** @type {string} The path Foundry serves the synthetic test map at. */
export const E2E_MAP_SRC = 'modules/wiretap-markup/test/state/e2e-map.png';

/** @type {string} The running record of the scene ids the e2e created. */
const RECORD_FILE = path.join(REPO_ROOT, 'test', 'state', 'scenes.json');

/**
 * @typedef {object} SceneRecord
 * @property {string} world - The id of the world the scenes belong to.
 * @property {string[]} ids - The ids of the scenes created and not yet deleted.
 */

/**
 * Read the running record.
 * @returns {SceneRecord | undefined} The record, or undefined when none was written yet.
 */
function readRecord() {
   if (!fs.existsSync(RECORD_FILE)) {
      return undefined;
   }
   return JSON.parse(fs.readFileSync(RECORD_FILE, 'utf8'));
}

/**
 * Write the running record.
 * @param {SceneRecord} record - The record to write.
 * @returns {void}
 */
function writeRecord(record) {
   fs.mkdirSync(path.dirname(RECORD_FILE), { recursive: true });
   fs.writeFileSync(RECORD_FILE, JSON.stringify(record, null, 3));
}

/**
 * Add a scene id to the running record. A record of another world is replaced.
 * @param {string} world - The world id.
 * @param {string} id - The id of the created scene.
 * @returns {void}
 */
function recordScene(world, id) {
   /** @type {SceneRecord | undefined} The record so far. */
   const record = readRecord();
   writeRecord({
      world,
      ids: record?.world === world ? [
         ...record.ids,
         id,
      ] : [id],
   });
}

/**
 * Create an inactive scene whose first level has the given image as its background, with valid data only, then check
 * that the level holds the background. The scene is created with `active: false` because Foundry activates a created
 * scene when none is active, and a drawn canvas holds the page past the 1,000 ms waits. The extra levels have no
 * background unless `backgroundOnEveryLevel` is set.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {object} options - The scene to create.
 * @param {string} options.name - The scene name; it starts with `E2E_SCENE_PREFIX`.
 * @param {string | null} [options.background] - The level background path; null for none.
 * @param {number} [options.width] - The scene width in pixels.
 * @param {number} [options.height] - The scene height in pixels.
 * @param {number} [options.gridSize] - The grid size in pixels.
 * @param {number} [options.padding] - The scene padding as a fraction of the size.
 * @param {number} [options.extraLevels] - How many levels follow the first level.
 * @param {boolean} [options.backgroundOnEveryLevel] - True to give every extra level the first level's background.
 * @returns {Promise<{ id: string, uuid: string, sceneX: number, sceneY: number, levelId: string, levelIds: string[] }>}
 * The scene id and uuid, the canvas position of the scene rectangle, the id of its first level and every level id in
 * creation order.
 */
export async function createTestScene(
   page,
   {
      name,
      background = E2E_MAP_SRC,
      width = 1000,
      height = 800,
      gridSize = 50,
      padding = 0.25,
      extraLevels = 0,
      backgroundOnEveryLevel = false,
   },
) {
   /** @type {{ id: string, world: string }} The new scene's id and its world. */
   const created = await page.evaluate(
      async (data) => {
         /** @type {Scene} The new scene. */
         const scene = await Scene.implementation.create({
            name: data.name,
            active: false,
            width: data.width,
            height: data.height,
            padding: data.padding,
            grid: {
               type: CONST.GRID_TYPES.GRIDLESS,
               size: data.gridSize,
               distance: 5,
               units: 'ft',
            },
            levels: [
               {
                  name: 'Floor',
                  background: { src: data.background },
               },
               ...Array.from({ length: data.extraLevels }, (unused, row) => ({
                  name: `Upper ${row + 1}`,
                  ...(data.backgroundOnEveryLevel ? { background: { src: data.background } } : {}),
               })),
            ],
         });
         return {
            id: scene.id,
            world: game.world.id,
         };
      },
      {
         name,
         background,
         width,
         height,
         gridSize,
         padding,
         extraLevels,
         backgroundOnEveryLevel,
      },
   );
   recordScene(created.world, created.id);
   /**
    * @type {{ uuid: string, sceneX: number, sceneY: number, levelId: string, levelIds: string[], src: string | null }}
    * The read-back.
    */
   const found = await page.evaluate((id) => {
      /** @type {Scene} The scene read back. */
      const scene = game.scenes.get(id);
      return {
         uuid: scene.uuid,
         sceneX: scene.dimensions.sceneX,
         sceneY: scene.dimensions.sceneY,
         levelId: scene.initialLevel.id,
         // The collection keeps creation order; Foundry's firstLevel reads it the same way
         // (FV/common/documents/scene.mjs:265).
         levelIds: [...scene.levels.keys()],
         src: scene.initialLevel.background.src ?? null,
      };
   }, created.id);
   if (found.src !== (background ?? null)) {
      throw new Error(`The scene's first level holds the background ${found.src}, not ${background}`);
   }
   return {
      id: created.id,
      uuid: found.uuid,
      sceneX: found.sceneX,
      sceneY: found.sceneY,
      levelId: found.levelId,
      levelIds: found.levelIds,
   };
}

/**
 * View a scene and wait until Foundry has drawn its canvas. The wait is on Foundry drawing the canvas, which is exempt
 * from the 1,000 ms limit.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} id - The id of the scene to view.
 * @returns {Promise<void>} Resolves once the canvas shows the scene.
 */
export async function viewScene(page, id) {
   await page.evaluate((sceneId) => game.scenes.get(sceneId).view(), id);
   await page.waitForFunction((sceneId) => canvas.ready && canvas.scene?.id === sceneId, id, { timeout: 30_000 });
}

/**
 * Delete the scenes in the running record, then write it empty. A scene already gone is skipped; a scene whose name
 * lacks the prefix is never deleted. A record of another world is left alone.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {Promise<void>} Resolves once the recorded scenes are deleted.
 */
export async function deleteRecordedScenes(page) {
   /** @type {SceneRecord | undefined} The running record. */
   const record = readRecord();
   if (!record || record.ids.length === 0 || record.world !== (await page.evaluate(() => game.world.id))) {
      return;
   }
   await page.evaluate(
      async ({ ids, prefix }) => {
         for (const id of ids) {
            /** @type {Scene | undefined} The recorded scene. */
            const scene = game.scenes.get(id);
            if (scene?.name.startsWith(prefix)) {
               await scene.delete();
            }
         }
      },
      {
         ids: record.ids,
         prefix: E2E_SCENE_PREFIX,
      },
   );
   writeRecord({
      world: record.world,
      ids: [],
   });
}

/**
 * Delete every scene whose name starts with the prefix, recorded or not.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {Promise<number>} How many scenes it found and deleted.
 * @throws {Error} When the world id does not start with `test-`; nothing is deleted then.
 */
export async function sweepPrefixedScenes(page) {
   return page.evaluate(async (prefix) => {
      if (!game.world.id.startsWith('test-')) {
         throw new Error(`The world ${game.world.id} is not a test world; no scene is deleted`);
      }
      /** @type {Scene[]} The scenes named with the prefix. */
      const found = game.scenes.filter((scene) => scene.name.startsWith(prefix));
      for (const scene of found) {
         await scene.delete();
      }
      return found.length;
   }, E2E_SCENE_PREFIX);
}
