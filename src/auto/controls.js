import { autoWalls } from '~/auto/autoWalls.js';
import { MarkupError } from '~/errors.js';

/** @type {string} The key of the tool in the walls control's tools. */
export const AUTO_WALLS_TOOL = 'autoWalls';

/**
 * Run auto walls for the button: the dialog asks, and a refusal or a kept-walls delete error becomes a warning.
 * @param {{ autoWalls: Function, warn: (text: string) => unknown, i18n: { format: Function } }} [deps] - The macro
 * API, the warning notification and the localizer.
 * @returns {Promise<void>} Resolves when the run ends.
 * @throws {Error} Any error that is not a MarkupError.
 */
export async function runAutoWallsFromButton(
   deps = {
      autoWalls,
      warn: (text) => ui.notifications.warn(text),
      i18n: game.i18n,
   },
) {
   try {
      /** @type {import('~/auto/autoWalls.js').AutoWallsResult | null} What the run did; null after a cancel. */
      const result = await deps.autoWalls({});
      if (result?.deleteError !== undefined) {
         deps.warn(deps.i18n.format('WIRETAP_MARKUP.AutoWalls.DeleteFailed', { error: result.deleteError }));
      }
   } catch (error) {
      if (!(error instanceof MarkupError)) {
         throw error;
      }
      deps.warn(deps.i18n.format('WIRETAP_MARKUP.AutoWalls.Failed', { message: error.message }));
   }
}

/**
 * Add the Auto walls button to the walls control; only a GM sees it.
 * @param {Record<string, { tools: Record<string, object> }>} controls - The scene controls by name.
 * @param {{ isGM: boolean, run: () => unknown }} [deps] - Whether the user is a GM, and what a click runs.
 * @returns {void}
 */
export function addAutoWallsTool(
   controls,
   deps = {
      isGM: game.user.isGM,
      run: runAutoWallsFromButton,
   },
) {
   /** @type {Record<string, object>} The tools of the walls control. */
   const tools = controls.walls.tools;
   tools[AUTO_WALLS_TOOL] = {
      name: 'autoWalls',
      order: Object.keys(tools).length + 1,
      title: 'WIRETAP_MARKUP.AutoWalls.Tool',
      icon: 'fa-solid fa-wand-magic-sparkles',
      button: true,
      visible: deps.isGM,
      onChange: () => deps.run(),
   };
}
