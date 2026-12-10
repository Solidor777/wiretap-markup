import { commitDraft } from '~/commit/commit.js';
import { draftStore } from '~/draft/store.js';
import { resolveTarget } from '~/scene/target.js';
import { readWindowStyle } from '~/settings.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';

/**
 * @typedef {object} MapCommitDeps
 * @property {typeof resolveTarget} resolve - Resolves the scene and level.
 * @property {{ get: Function }} store - The draft store.
 * @property {typeof readWindowStyle} readWindowStyle - Reads the Default window style setting.
 * @property {typeof commitDraft} commit - Writes the draft to the scene.
 */

/** @type {{ definition: object, handler: Function }} The `map_commit` tool; its handler is set below. */
export const mapCommitTool = {
   definition: {
      name: 'map_commit',
      version: '1.0.0',
      description: 'Write the draft as walls and stair and ladder regions, replacing what map_commit wrote from this '
         + 'level. Hand-made and auto walls stay unless removeOtherWalls.',
      requires: 'api',
      mutates: true,
      inputSchema: {
         type: 'object',
         properties: {
            scene: SCENE_ARG,
            level: LEVEL_ARG,
            userAsked: { type: 'boolean' },
            removeOtherWalls: { type: 'boolean' },
            reason: {
               type: 'string',
               minLength: 1,
               maxLength: 500,
            },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Write the draft of the target level to the scene as walls and level-link regions.
 * @param {{ scene?: string, level?: string, userAsked?: boolean, removeOtherWalls?: boolean, reason?: string }} args -
 * The tool arguments.
 * @param {{ core: object }} ctx - The Wiretap handler context.
 * @param {MapCommitDeps} [deps] - The collaborators, injectable for tests.
 * @returns {Promise<import('~/commit/commit.js').CommitResult>} What was created, deleted and kept.
 */
export async function mapCommitHandler(
   args,
   ctx,
   deps = {
      resolve: resolveTarget,
      store: draftStore,
      readWindowStyle,
      commit: commitDraft,
   },
) {
   /** @type {import('~/scene/target.js').MapTarget} The target level. */
   const target = deps.resolve(args);
   return deps.commit({
      target,
      draft: deps.store.get(target.key),
      core: ctx.core,
      windowStyle: deps.readWindowStyle(),
      userAsked: args.userAsked,
      removeOtherWalls: args.removeOtherWalls,
      reason: args.reason,
   });
}

mapCommitTool.handler = mapCommitHandler;
