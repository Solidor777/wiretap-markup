import { applyEdits, countOpenings, createDraft } from '~/draft/model.js';
import { draftStore } from '~/draft/store.js';
import { resolveTarget } from '~/scene/target.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';

/**
 * @typedef {object} MapEditDeps
 * @property {typeof resolveTarget} resolve - Resolves the scene and level.
 * @property {{ get: Function, set: Function }} store - The draft store.
 */

/** @type {{ definition: object, handler: Function }} The `map_edit` tool; its handler is set below. */
export const mapEditTool = {
   definition: {
      name: 'map_edit',
      version: '1.0.0',
      description: 'Edit the map markup draft by id: add, delete, move, insert, split, join, set kind, add an opening. '
         + 'Ops apply in order, all or none.',
      requires: 'api',
      mutates: false,
      strictNested: true,
      inputSchema: {
         type: 'object',
         properties: {
            scene: SCENE_ARG,
            level: LEVEL_ARG,
            ops: {
               type: 'array',
               minItems: 1,
               maxItems: 100,
               items: {
                  type: 'object',
                  properties: {
                     op: {
                        type: 'string',
                        enum: ['add', 'delete', 'move', 'insert', 'split', 'join', 'set', 'opening'],
                     },
                     id: { type: 'string', minLength: 1, maxLength: 12 },
                     with: { type: 'string', minLength: 1, maxLength: 12 },
                     at: { type: 'integer', minimum: 0, maximum: 10000 },
                     points: { type: 'array', minItems: 2, maxItems: 400, items: { type: 'number' } },
                     kind: {
                        type: 'string',
                        enum: ['wall', 'fence', 'curtain', 'door', 'secret', 'window', 'gap'],
                     },
                     style: { type: 'string', enum: ['clear', 'closeup'] },
                     spaces: { type: 'number', minimum: 0.25, maximum: 20 },
                     inside: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } },
                  },
                  required: ['op'],
                  additionalProperties: false,
               },
            },
         },
         required: ['ops'],
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Apply edit ops to the draft of the target level, starting a trace draft when none exists.
 * @param {{ scene?: string, level?: string, ops: object[] }} args - The tool arguments.
 * @param {object} ctx - The Wiretap handler context; unused.
 * @param {MapEditDeps} [deps] - The target resolver and the draft store.
 * @returns {Promise<{ applied: number, created: string[], runs: number, openings: number }>} The counts and the ids
 * the ops created.
 */
export async function mapEditHandler(args, ctx, deps = { resolve: resolveTarget, store: draftStore }) {
   /** @type {import('~/scene/target.js').MapTarget} The target level. */
   const target = deps.resolve(args);
   /** @type {object} The draft the ops start from. */
   const current = deps.store.get(target.key) ?? createDraft('trace');
   /** @type {{ draft: object, created: string[] }} The edited draft and the ids it created. */
   const result = applyEdits(current, args.ops, {
      width: target.canvasSize.width,
      height: target.canvasSize.height,
      gridSize: target.gridSize,
   });
   deps.store.set(target.key, result.draft);
   return {
      applied: args.ops.length,
      created: result.created,
      runs: result.draft.runs.length,
      openings: countOpenings(result.draft),
   };
}

mapEditTool.handler = mapEditHandler;
