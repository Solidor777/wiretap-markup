import { MarkupError } from '~/errors.js';
import { runChecks } from '~/check/checks.js';
import { draftStore } from '~/draft/store.js';
import { resolveTarget } from '~/scene/target.js';
import { readWindowStyle } from '~/settings.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';

/**
 * @typedef {object} MapCheckDeps
 * @property {typeof resolveTarget} resolve - Resolves the scene and level.
 * @property {{ get: Function, set: Function }} store - The draft store.
 * @property {typeof readWindowStyle} readWindowStyle - Reads the Default window style setting.
 */

/** @type {{ definition: object, handler: Function }} The `map_check` tool; its handler is set below. */
export const mapCheckTool = {
   definition: {
      name: 'map_check',
      version: '1.0.0',
      description: 'Check the draft for likely mistakes by id: unknown openings, loose ends, unhosted doors, sealed '
         + 'rooms, leaks. Sets window inside sides.',
      requires: 'api',
      mutates: false,
      result: { budgetBytes: 4000 },
      inputSchema: {
         type: 'object',
         properties: {
            scene: SCENE_ARG,
            level: LEVEL_ARG,
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Check the draft of the target level and store it back with any inside points the check set.
 * @param {{ scene?: string, level?: string }} args - The tool arguments.
 * @param {object} ctx - The Wiretap handler context; unused.
 * @param {MapCheckDeps} [deps] - The target resolver, the draft store and the setting reader.
 * @returns {Promise<import('~/check/checks.js').CheckReport & { windowStyle: string }>} The report and the Default
 * window style.
 * @throws {MarkupError} DRAFT_EMPTY when the level has no draft or the draft holds no run.
 */
export async function mapCheckHandler(
   args,
   ctx,
   deps = {
      resolve: resolveTarget,
      store: draftStore,
      readWindowStyle,
   },
) {
   /** @type {import('~/scene/target.js').MapTarget} The target level. */
   const target = deps.resolve(args);
   /** @type {import('~/draft/model.js').Draft | undefined} The level's draft. */
   const draft = deps.store.get(target.key);
   if (!draft || draft.runs.length === 0) {
      throw new MarkupError('DRAFT_EMPTY', 'There is no draft to check.');
   }
   /** @type {import('~/check/checks.js').CheckReport} The report; the draft now holds the new inside points. */
   const report = runChecks(draft, target);
   deps.store.set(target.key, draft);
   return {
      ...report,
      windowStyle: deps.readWindowStyle(),
   };
}

mapCheckTool.handler = mapCheckHandler;
