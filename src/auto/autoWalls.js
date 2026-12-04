import { MarkupError } from '~/errors.js';
import { COMMIT_CHUNK, FAILURE_TEXT_MAX, REASON_MAX, chunksOf, cutUtf8 } from '~/commit/commit.js';
import { planAutoWalls } from '~/auto/autoPlan.js';
import { detectLevelRuns } from '~/auto/detectWalls.js';
import { confirmAutoWalls } from '~/auto/dialog.js';
import { foundryWriter } from '~/auto/writers.js';
import { resolveTarget } from '~/scene/target.js';
import { readWindowStyle } from '~/settings.js';

/**
 * @typedef {object} AutoWallsOptions
 * @property {string} [sceneId] - The scene; the viewed scene when omitted.
 * @property {string} [levelId] - The level; the scene's initial level when omitted.
 * @property {number[]} [region] - [x, y, width, height] in scene px; the whole scene rectangle when omitted.
 * @property {boolean} [confirm] - False skips the confirmation dialog.
 */

/**
 * @typedef {object} AutoWallsSummary
 * @property {string} sceneName - The name of the scene the walls go on.
 * @property {string} levelName - The name of the level the walls belong to.
 * @property {number} walls - The walls about to be placed.
 * @property {number} doors - The door and secret door openings among them.
 * @property {number} windows - The window openings among them.
 * @property {number} replaced - The earlier auto walls about to be replaced.
 */

/**
 * @typedef {object} AutoWallsResult
 * @property {number} placed - The walls created.
 * @property {number} replaced - The earlier auto walls deleted.
 * @property {number} doors - The door and secret door openings found.
 * @property {number} windows - The window openings found.
 * @property {number} gaps - The gap openings found.
 * @property {string} [deleteError] - The code and the bounded message of the refused or failed delete.
 * @property {string} [note] - What the scene holds after a failed delete.
 */

/** @typedef {import('~/scene/target.js').MapTarget} MapTarget */
/** @typedef {import('~/auto/writers.js').WallWriter} WallWriter */

/**
 * @typedef {object} AutoWallsDeps
 * @property {boolean} isGM - Whether the current user is a GM.
 * @property {typeof import('~/scene/target.js').resolveTarget} resolve - Resolves the scene and level.
 * @property {typeof import('~/auto/detectWalls.js').detectLevelRuns} detect - Detects the runs.
 * @property {() => string} readWindowStyle - Reads the Default window style setting.
 * @property {(summary: AutoWallsSummary, signal?: AbortSignal) => Promise<boolean>} confirm - Asks the GM; true
 * places the walls.
 * @property {{ start: () => unknown, end: (handle: unknown) => void }} notice - The working notice shown during
 * detection.
 * @property {() => Promise<void>} paint - Lets the browser paint the notice before detection blocks it.
 * @property {(target: MapTarget, reason: string) => WallWriter} writer - Builds the writer of this run.
 * @property {Document} document - The DOM document that creates the detector's canvas.
 * @property {AbortSignal} [signal] - The call's abort signal.
 */

/** @type {string} What the scene holds after the earlier auto walls could not be deleted. */
export const AUTO_WALLS_NOTE =
   'The scene keeps the earlier auto walls and the new ones until the earlier ones are deleted.';

/**
 * Create the walls in chunks.
 * @param {import('~/auto/writers.js').WallWriter} writer - The object that creates the walls in the scene.
 * @param {object[]} data - The wall data.
 * @returns {Promise<void>} Resolves when every wall exists.
 * @throws {MarkupError} PLACE_FAILED naming how many walls exist.
 */
async function placeWalls(writer, data) {
   /** @type {number} The walls created so far. */
   let done = 0;
   for (const chunk of chunksOf(data, COMMIT_CHUNK)) {
      try {
         await writer.create(chunk);
      } catch (error) {
         throw new MarkupError(
            'PLACE_FAILED',
            `${done} of ${data.length} walls placed, then: ${cutUtf8(String(error?.message), FAILURE_TEXT_MAX)}`,
         );
      }
      done += chunk.length;
   }
}

/**
 * Find the level's walls, ask the GM, place the new walls and replace only the earlier auto walls.
 * @param {AutoWallsOptions} options - The scene, level, region and whether to ask.
 * @param {AutoWallsDeps} deps - The collaborators.
 * @returns {Promise<AutoWallsResult | null>} What was placed and replaced, or null when the GM cancels.
 * @throws {MarkupError} GM_ONLY, NO_WALLS_FOUND, PLACE_FAILED or a scene, level, background or region code.
 */
export async function runAutoWalls(options, deps) {
   if (!deps.isGM) {
      throw new MarkupError('GM_ONLY', 'Auto walls runs only for a GM.');
   }
   /** @type {import('~/scene/target.js').MapTarget} The resolved scene and level. */
   const target = deps.resolve({
      scene: options.sceneId,
      level: options.levelId,
   });
   /** @type {unknown} The notice handle. */
   const handle = deps.notice.start();
   /** @type {{ draft: import('~/draft/model.js').Draft, region: import('~/view/plan.js').Region }} The detection. */
   let found;
   try {
      await deps.paint();
      found = await deps.detect(target, {
         document: deps.document,
         region: options.region,
         signal: deps.signal,
      });
   } finally {
      deps.notice.end(handle);
   }
   if (found.draft.runs.length === 0) {
      throw new MarkupError('NO_WALLS_FOUND', 'No walls were found in the level background.');
   }
   /** @type {import('~/auto/autoPlan.js').AutoWallsPlan} The walls to create and replace. */
   const plan = planAutoWalls(target, found.draft, {
      windowStyle: deps.readWindowStyle(),
      region: options.region === undefined ? undefined : found.region,
   });
   if (options.confirm !== false) {
      /** @type {boolean} Whether the GM agreed. */
      const ok = await deps.confirm({
         sceneName: target.scene.name,
         levelName: target.level.name,
         walls: plan.data.length,
         doors: plan.doors,
         windows: plan.windows,
         replaced: plan.earlier.length,
      }, deps.signal);
      deps.signal?.throwIfAborted();
      if (!ok) {
         return null;
      }
   }
   /** @type {string} The reason the GM sees when the delete is approved. */
   const reason = `Replace ${plan.earlier.length} auto walls on ${target.scene.name}, level ${target.level.name}.`
      .slice(0, REASON_MAX);
   /** @type {import('~/auto/writers.js').WallWriter} The writer of this run. */
   const writer = deps.writer(target, reason);
   await placeWalls(writer, plan.data);
   /** @type {number} The earlier auto walls deleted so far. */
   let deleted = 0;
   /** @type {AutoWallsResult} The counts handed back. */
   const result = {
      placed: plan.data.length,
      replaced: 0,
      doors: plan.doors,
      windows: plan.windows,
      gaps: plan.gaps,
   };
   try {
      for (const chunk of chunksOf(plan.earlier, COMMIT_CHUNK)) {
         await writer.remove(chunk);
         deleted += chunk.length;
      }
   } catch (error) {
      result.deleteError = (error?.code ? `${error.code}: ` : '') + cutUtf8(String(error?.message), FAILURE_TEXT_MAX);
      result.note = AUTO_WALLS_NOTE;
   }
   result.replaced = deleted;
   return result;
}

/**
 * Build the collaborators of a run in the GM's own browser: Foundry's dialog, notifications and scene documents.
 * @returns {AutoWallsDeps} The dependencies of `runAutoWalls`.
 */
export function foundryDeps() {
   return {
      isGM: game.user.isGM,
      resolve: resolveTarget,
      detect: detectLevelRuns,
      readWindowStyle,
      confirm: confirmAutoWalls,
      notice: {
         start: () => ui.notifications.info(
            game.i18n.localize('WIRETAP_MARKUP.AutoWalls.Working'),
            { permanent: true },
         ),
         end: (handle) => ui.notifications.remove(handle),
      },
      // One animation frame draws the notice; the macrotask after it lets that frame reach the screen before the
      // synchronous detection holds the page.
      paint: () => new Promise((resolve) => {
         requestAnimationFrame(() => setTimeout(resolve, 0));
      }),
      writer: (target) => foundryWriter(target.scene),
      document: globalThis.document,
   };
}

/**
 * The macro API: run auto walls on a scene level in this browser.
 * @param {AutoWallsOptions} [options] - The scene, level, region and whether to ask.
 * @returns {Promise<AutoWallsResult | null>} What was placed and replaced, or null when the GM cancels.
 * @throws {MarkupError} GM_ONLY, NO_WALLS_FOUND, PLACE_FAILED or a scene, level, background or region code.
 */
export function autoWalls(options = {}) {
   return runAutoWalls(options, foundryDeps());
}
