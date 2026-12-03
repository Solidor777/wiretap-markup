import { draftStore } from '~/draft/store.js';
import { loadImage, rethrowUnreadable } from '~/scene/background.js';
import { requireBackground, resolveTarget } from '~/scene/target.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';
import { encodeWithin } from '~/view/encode.js';
import { latticeStep, planView, viewRegion } from '~/view/plan.js';
import { drawView, visibleRuns, visibleWalls } from '~/view/render.js';
import { wallsOnLevel } from '~/view/walls.js';

/**
 * @typedef {object} MapViewDeps
 * @property {typeof resolveTarget} resolve - Resolves the scene and level.
 * @property {{ get: Function }} store - The draft store.
 * @property {typeof loadImage} loadImage - Loads the background image.
 * @property {typeof drawView} drawView - Draws one view.
 * @property {typeof encodeWithin} encodeWithin - Encodes a view within the image size budget.
 */

/** @type {number} The decimal factor that rounds the reported scale to 3 places. */
const SCALE_PRECISION = 1000;

/** @type {{ definition: object, handler: Function }} The `map_view` tool; its handler is set below. */
export const mapViewTool = {
   definition: {
      name: 'map_view',
      version: '1.0.0',
      description: 'One PNG view of the scene map with a scene-pixel lattice: area whole|nw|ne|sw|se or region '
         + '[x,y,w,h]; overlay draft|walls|none.',
      requires: 'dom',
      mutates: false,
      inputSchema: {
         type: 'object',
         properties: {
            scene: SCENE_ARG,
            level: LEVEL_ARG,
            area: {
               type: 'string',
               enum: [
                  'whole',
                  'nw',
                  'ne',
                  'sw',
                  'se',
               ],
            },
            region: {
               type: 'array',
               minItems: 4,
               maxItems: 4,
               items: { type: 'number' },
            },
            overlay: {
               type: 'string',
               enum: [
                  'draft',
                  'walls',
                  'none',
               ],
            },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Render one view of the level map as a PNG.
 * @param {{ scene?: string, level?: string, area?: string, region?: number[], overlay?: string }} args - The tool
 * arguments; `overlay` defaults to `draft`.
 * @param {{ dom: { document: Document }, shape: { images: Function } }} ctx - The Wiretap handler context.
 * @param {MapViewDeps} [deps] - The collaborators, injectable for tests.
 * @returns {Promise<unknown>} The result fields paired with one PNG image.
 */
export async function mapViewHandler(
   args,
   ctx,
   deps = {
      resolve: resolveTarget,
      store: draftStore,
      loadImage,
      drawView,
      encodeWithin,
   },
) {
   /** @type {import('~/scene/target.js').MapTarget} The target level. */
   const target = deps.resolve(args);
   /** @type {string} The background image path. */
   const src = requireBackground(target);
   /** @type {import('~/view/plan.js').Region} The scene region to show. */
   const region = viewRegion(target, args);
   /** @type {string} The overlay to draw. */
   const overlayKind = args.overlay ?? 'draft';
   /** @type {object[]} The draft runs to draw. */
   const runs = overlayKind === 'draft' ? (deps.store.get(target.key)?.runs ?? []) : [];
   /** @type {object[]} The level's walls to draw. */
   const walls = overlayKind === 'walls' ? wallsOnLevel(target.scene, target.levelId) : [];
   /** @type {HTMLImageElement} The background image. */
   const image = await deps.loadImage(ctx.dom.document, src);
   /** @type {{ data: string, factor: number }} The encoded view and its shrink factor. */
   let encoded;
   try {
      encoded = await deps.encodeWithin((factor) => deps.drawView(
         ctx.dom.document,
         image,
         target,
         region,
         planView(region, factor),
         overlayKind === 'draft' ? { runs } : { walls },
      ));
   } catch (error) {
      rethrowUnreadable(error);
   }
   /** @type {number} The scene px per image px of the returned image. */
   const scale = Math.round(SCALE_PRECISION / planView(region, encoded.factor).scale) / SCALE_PRECISION;
   return ctx.shape.images(
      {
         scene: target.sceneId,
         level: target.levelId,
         region: [
            region.x,
            region.y,
            region.width,
            region.height,
         ],
         scale,
         step: latticeStep(region),
         overlay: overlayKind,
         shown: overlayKind === 'walls' ? visibleWalls(walls, region).length : visibleRuns(runs, region).length,
      },
      [
         {
            data: encoded.data,
            mimeType: 'image/png',
         },
      ],
   );
}

mapViewTool.handler = mapViewHandler;
