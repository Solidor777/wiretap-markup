import { MarkupError } from '~/errors.js';
import { draftKey } from '~/draft/store.js';

/**
 * @typedef {object} MapTarget
 * @property {object} scene - The Scene document.
 * @property {object} level - The Level document.
 * @property {string} sceneId - The id of the scene document.
 * @property {string} levelId - The id of the level document.
 * @property {string} key - The draft key, `draftKey(sceneId, levelId)`.
 * @property {{ x: number, y: number, width: number, height: number }} rect - The scene rectangle: sceneX, sceneY,
 * sceneWidth and sceneHeight.
 * @property {{ width: number, height: number }} canvasSize - The canvas size, padding included.
 * @property {number} gridSize - The scene's pixels per space.
 * @property {number} distance - The grid distance units per space.
 * @property {string} units - The grid distance unit label.
 */

/** @typedef {{ x: number, y: number, width: number, height: number }} Region - A rectangle in scene px. */

/** @type {Readonly<Record<string, number | string>>} The only background placement the tools can map pixels onto. */
const DEFAULT_PLACEMENT = Object.freeze({
   anchorX: 0.5,
   anchorY: 0.5,
   offsetX: 0,
   offsetY: 0,
   fit: 'fill',
   scaleX: 1,
   scaleY: 1,
   rotation: 0,
});

/**
 * Resolve the scene and level a tool works on.
 * @param {{ scene?: string, level?: string }} args - The tool arguments.
 * @param {object} [env] - The global scope that holds `game`, injectable for tests.
 * @returns {MapTarget} The resolved scene, level and their geometry.
 * @throws {MarkupError} SCENE_NOT_FOUND or LEVEL_NOT_FOUND when the id or the default does not resolve.
 */
export function resolveTarget(args, env = globalThis) {
   /** @type {object | undefined} The scene the tool works on. */
   const scene = args.scene === undefined ? env.game.scenes.viewed : env.game.scenes.get(args.scene);
   if (!scene) {
      throw new MarkupError(
         'SCENE_NOT_FOUND',
         args.scene === undefined ? 'No scene is being viewed; pass scene.' : `No scene ${args.scene}.`,
      );
   }
   /** @type {object | undefined} The level the tool works on. */
   const level = args.level === undefined ? scene.initialLevel : scene.levels.get(args.level);
   if (!level) {
      throw new MarkupError(
         'LEVEL_NOT_FOUND',
         args.level === undefined ? 'The scene has no level.' : `No level ${args.level}.`,
      );
   }
   /** @type {object} The scene dimensions. */
   const dims = scene.dimensions;
   return {
      scene,
      level,
      sceneId: scene.id,
      levelId: level.id,
      key: draftKey(scene.id, level.id),
      rect: {
         x: dims.sceneX,
         y: dims.sceneY,
         width: dims.sceneWidth,
         height: dims.sceneHeight,
      },
      canvasSize: {
         width: dims.width,
         height: dims.height,
      },
      gridSize: dims.size,
      distance: dims.distance,
      units: scene.grid.units,
   };
}

/**
 * Return the level's background image path after checking it sits in the default placement.
 * @param {MapTarget} target - The resolved map target.
 * @returns {string} The path of the level background image.
 * @throws {MarkupError} NO_BACKGROUND or BACKGROUND_TRANSFORMED.
 */
export function requireBackground(target) {
   /** @type {string | null | undefined} The background image path. */
   const src = target.level.background?.src;
   if (!src) {
      throw new MarkupError('NO_BACKGROUND', 'The level has no background image.');
   }
   /** @type {Record<string, number | string>} The level's background placement. */
   const textures = target.level.textures ?? {};
   for (const [field, expected] of Object.entries(DEFAULT_PLACEMENT)) {
      if (textures[field] !== expected) {
         throw new MarkupError(
            'BACKGROUND_TRANSFORMED',
            'The level background is moved, scaled, rotated or not set to fill; reset its placement.',
         );
      }
   }
   return src;
}
