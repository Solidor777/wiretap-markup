import { draftStore } from '~/draft/store.js';
import { resolveTarget } from '~/scene/target.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';
import { drawDraft } from '~/view/draftLayer.js';

/**
 * @typedef {object} MapViewDeps
 * @property {typeof resolveTarget} resolve - Resolves the scene and level.
 * @property {{ get: Function }} store - The draft store.
 */

/** @type {{ definition: object, handler: Function }} The `map_view` tool; its handler is set below. */
export const mapViewTool = {
   definition: {
      name: 'map_view',
      version: '1.0.0',
      description: "One PNG view of a scene level, drawn by Wiretap's view_scene: area whole|nw|ne|sw|se or region "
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
 * Render one view of the level map through Wiretap's core view. The `draft` overlay paints the level's stored draft
 * through the core view's `draw` hook; the `walls` overlay is the core view's own walls overlay. Tiles are left out,
 * because markup reads only the level background.
 * @param {{ scene?: string, level?: string, area?: string, region?: number[], overlay?: string }} args - The tool
 * arguments; `overlay` defaults to `draft`.
 * @param {{ core: { viewScene: Function } }} ctx - The Wiretap handler context.
 * @param {MapViewDeps} [deps] - The collaborators, injectable for tests.
 * @returns {Promise<unknown>} What `ctx.core.viewScene` returns, unchanged: its text paired with one PNG.
 * @throws {import('~/errors.js').MarkupError} SCENE_NOT_FOUND or LEVEL_NOT_FOUND before the core view is called; the
 * core view's own refusals pass through.
 */
export async function mapViewHandler(
   args,
   ctx,
   deps = {
      resolve: resolveTarget,
      store: draftStore,
   },
) {
   /** @type {import('~/scene/target.js').MapTarget} The target level; its key finds the draft. */
   const target = deps.resolve(args);
   /** @type {string} The overlay to draw. */
   const overlay = args.overlay ?? 'draft';
   /** @type {Record<string, unknown>} The core view arguments; a key whose argument is absent is left out. */
   const viewArgs = {
      scene: target.sceneId,
      level: target.levelId,
      ...(args.area === undefined ? {} : { area: args.area }),
      ...(args.region === undefined ? {} : { region: args.region }),
      overlays: overlay === 'walls' ? ['walls'] : [],
      tiles: 'none',
   };
   if (overlay !== 'draft') {
      return ctx.core.viewScene(viewArgs, {});
   }
   /** @type {import('~/draft/model.js').Draft | undefined} The level's stored draft, read once for every render. */
   const draft = deps.store.get(target.key);
   return ctx.core.viewScene(viewArgs, { draw: (context2d, transform) => drawDraft(context2d, transform, draft) });
}

mapViewTool.handler = mapViewHandler;
