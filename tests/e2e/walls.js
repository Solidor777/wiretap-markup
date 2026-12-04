import { E2E_SCENE_PREFIX, createTestScene, viewScene } from './scenes.js';
import { setSetting } from './worldState.js';

/** @type {string} The flag scope of this module, the marker of its walls. */
const FLAG = 'wiretap-markup';

/**
 * @typedef {object} WallRow
 * @property {string} id - The wall id.
 * @property {number[]} c - The wall's two end points.
 * @property {number} move - The movement restriction.
 * @property {number} sight - The sight restriction.
 * @property {number} door - The door type.
 * @property {number} dir - The edge direction.
 * @property {number | null} sightRange - The sight proximity threshold; null when the wall has none.
 * @property {{ run?: string, opening?: string, source?: string } | undefined} flag - This module's flag, when the
 * wall carries it.
 */

/**
 * @typedef {object} TestScene
 * @property {string} id - The scene id.
 * @property {number} sceneX - The canvas x of the scene rectangle.
 * @property {number} sceneY - The canvas y of the scene rectangle.
 * @property {string} levelId - The id of the scene's level, the one a commit writes to.
 */

/**
 * Create a prefixed scene and view it, because Foundry deletes placeables only on a drawn canvas.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} label - The scene name suffix.
 * @param {number} [extraLevels] - How many levels follow the level a commit writes to.
 * @returns {Promise<TestScene>} The created scene, drawn on the canvas.
 */
export async function viewedScene(page, label, extraLevels = 0) {
   /** @type {Awaited<ReturnType<typeof createTestScene>>} The new scene. */
   const scene = await createTestScene(page, {
      name: E2E_SCENE_PREFIX + label,
      extraLevels,
   });
   await viewScene(page, scene.id);
   return scene;
}

/**
 * Create hand-made walls (no flag) in the scene.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene that receives the walls.
 * @param {number} count - How many walls to create.
 * @param {string[]} levels - The level ids every wall is set to; empty for walls with no level.
 * @returns {Promise<void>} Resolves once the walls exist.
 */
export async function createHandMadeWalls(page, sceneId, count, levels) {
   await page.evaluate(
      async ({ id, total, levelIds }) => {
         /** @type {object[]} The wall data, one short wall per row. */
         const data = Array.from({ length: total }, (unused, row) => ({
            levels: levelIds,
            c: [
               300,
               300 + row * 10,
               400,
               300 + row * 10,
            ],
         }));
         await game.scenes.get(id).createEmbeddedDocuments('Wall', data);
      },
      {
         id: sceneId,
         total: count,
         levelIds: levels,
      },
   );
}

/**
 * Read the walls of a scene.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene whose walls are read.
 * @returns {Promise<WallRow[]>} Every wall with the fields the tests compare.
 */
export async function readWalls(page, sceneId) {
   return page.evaluate(
      ({ id, scope }) =>
         game.scenes.get(id).walls.map((wall) => ({
            id: wall.id,
            c: [...wall.c],
            move: wall.move,
            sight: wall.sight,
            door: wall.door,
            dir: wall.dir,
            sightRange: wall.threshold?.sight ?? null,
            flag: wall.flags?.[scope],
         })),
      {
         id: sceneId,
         scope: FLAG,
      },
   );
}

/**
 * Set a Wiretap write permission on the page.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {'allow' | 'ask' | 'deny'} value - The Maps-deletes value.
 * @returns {Promise<void>} Resolves once the setting reads the value.
 */
export async function setMapDeletes(page, value) {
   await setSetting(page, 'wiretap', 'mapDeletes', value);
}
