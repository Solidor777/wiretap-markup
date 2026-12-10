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
 * @property {string[]} levels - The wall's level ids, sorted; empty for a wall on every level.
 * @property {{ home?: string, run?: string, opening?: string, source?: string } | undefined} flag - This module's
 * flag, when the wall carries it.
 */

/**
 * @typedef {object} TestScene
 * @property {string} id - The scene id.
 * @property {number} sceneX - The canvas x of the scene rectangle.
 * @property {number} sceneY - The canvas y of the scene rectangle.
 * @property {string} levelId - The id of the scene's level, the one a commit writes to.
 */

/**
 * Create a prefixed scene and view it: the Auto walls button names no scene and works on the viewed one, and the tests
 * that pause the render loop stop the drawn canvas's ticker.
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
            levels: [...wall.levels].sort(),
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

/**
 * @typedef {object} RegionRow
 * @property {string} id - The region id.
 * @property {string} name - The region name.
 * @property {string[]} levels - The region's level ids, sorted; empty for a region on every level.
 * @property {object[]} shapes - The region's shape data.
 * @property {{ type: string, movementActions: string[] }[]} behaviors - Each behaviour's type and, for a change-level
 * behaviour, the movement actions that trigger it (empty for other types).
 * @property {{ home?: string, link?: string } | undefined} flag - This module's flag, when the region carries it.
 */

/**
 * Read the regions of a scene.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene whose regions are read.
 * @returns {Promise<RegionRow[]>} Every region with the fields the tests compare.
 */
export async function readRegions(page, sceneId) {
   return page.evaluate(
      ({ id, scope }) =>
         game.scenes.get(id).regions.map((region) => ({
            id: region.id,
            name: region.name,
            levels: [...region.levels].sort(),
            shapes: region.shapes.map((shape) => shape.toObject()),
            behaviors: region.behaviors.map((behavior) => ({
               type: behavior.type,
               movementActions: [...(behavior.system.movementActions ?? [])],
            })),
            flag: region.flags?.[scope],
         })),
      {
         id: sceneId,
         scope: FLAG,
      },
   );
}

/**
 * Create a hand-made region (no module flag, no behaviour): one rectangle inside the scene rectangle.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene that receives the region.
 * @param {string[]} levels - The level ids the region is set to.
 * @returns {Promise<string>} The id of the created region.
 */
export async function createHandMadeRegion(page, sceneId, levels) {
   return page.evaluate(
      async ({ id, name, levelIds }) => {
         /** @type {RegionDocument[]} The created region. */
         const created = await game.scenes.get(id).createEmbeddedDocuments('Region', [
            {
               name,
               levels: levelIds,
               shapes: [
                  {
                     type: 'rectangle',
                     x: 300,
                     y: 600,
                     width: 100,
                     height: 100,
                  },
               ],
            },
         ]);
         return created[0].id;
      },
      {
         id: sceneId,
         name: E2E_SCENE_PREFIX + 'Hand Region',
         levelIds: levels,
      },
   );
}
