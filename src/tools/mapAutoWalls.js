import { foundryDeps, runAutoWalls } from '~/auto/autoWalls.js';
import { coreWriter } from '~/auto/writers.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';

/** @type {number} The largest `timeoutMs` a call may ask for: ten minutes for the GM to answer the dialog. */
export const AUTO_WALLS_TIMEOUT_MAX_MS = 600000;

/**
 * @typedef {object} MapAutoWallsDeps
 * @property {typeof runAutoWalls} run - Runs auto walls.
 * @property {typeof foundryDeps} base - Builds the collaborators of a run in the GM's browser.
 */

/** @type {{ definition: object, handler: Function }} The `map_auto_walls` tool; its handler is set below. */
export const mapAutoWallsTool = {
   definition: {
      name: 'map_auto_walls',
      version: '1.0.0',
      description: 'Only when the user asks for auto walls: finds walls in the level background, shows the GM a '
         + 'confirmation dialog and places rough walls for the GM to finish. Never the start of your own markup.',
      requires: 'api',
      mutates: true,
      inputSchema: {
         type: 'object',
         properties: {
            scene: SCENE_ARG,
            level: LEVEL_ARG,
            region: {
               type: 'array',
               minItems: 4,
               maxItems: 4,
               items: { type: 'number' },
            },
            timeoutMs: {
               type: 'integer',
               minimum: 1000,
               maximum: AUTO_WALLS_TIMEOUT_MAX_MS,
            },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Run auto walls for an agent: the GM always sees the confirmation dialog, and the walls go through Wiretap's core.
 * @param {{ scene?: string, level?: string, region?: number[], timeoutMs?: number }} args - The tool arguments.
 * @param {{ core: object, signal: AbortSignal }} ctx - The Wiretap handler context.
 * @param {MapAutoWallsDeps} [deps] - The collaborators, injectable for tests.
 * @returns {Promise<import('~/auto/autoWalls.js').AutoWallsResult | { cancelled: true }>} What was placed and
 * replaced, or `{ cancelled: true }` when the GM cancels.
 * @throws {import('~/errors.js').MarkupError} GM_ONLY, NO_WALLS_FOUND, PLACE_FAILED or a scene, level, background or
 * region code.
 */
export async function mapAutoWallsHandler(
   args,
   ctx,
   deps = {
      run: runAutoWalls,
      base: foundryDeps,
   },
) {
   /** @type {import('~/auto/autoWalls.js').AutoWallsResult | null} The result, or null when the GM cancels. */
   const result = await deps.run({
      sceneId: args.scene,
      levelId: args.level,
      region: args.region,
      confirm: true,
   }, {
      ...deps.base(),
      writer: (target, reason) => coreWriter(ctx.core, target.scene, reason),
      signal: ctx.signal,
   });
   return result ?? { cancelled: true };
}

mapAutoWallsTool.handler = mapAutoWallsHandler;
