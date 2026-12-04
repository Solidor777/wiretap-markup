/** @type {string} The CSS class of the confirmation dialog window. */
export const AUTO_WALLS_DIALOG_CLASS = 'wiretap-markup-auto-walls';

/** @typedef {import('~/auto/autoWalls.js').AutoWallsSummary} AutoWallsSummary */

/**
 * @typedef {object} Deps
 * @property {{ confirm: Function }} DialogV2 - Foundry's dialog class.
 * @property {{ format: Function, localize: Function }} i18n - Foundry's localizer.
 * @property {(text: string) => string} escape - Escapes text for HTML.
 */

/**
 * Build the dialog body: the target, what will be placed, what will be replaced, what stays and the rough-start note.
 * @param {AutoWallsSummary} summary - What the run is about to do.
 * @param {{ format: Function, localize: Function }} i18n - Foundry's localizer.
 * @param {(text: string) => string} escape - Escapes text for HTML; applied to the scene and level names.
 * @returns {string} Five paragraphs of HTML.
 */
export function autoWallsDialogContent(summary, i18n, escape) {
   /** @type {string[]} The paragraph texts in display order. */
   const lines = [
      i18n.format('WIRETAP_MARKUP.AutoWalls.Target', {
         scene: escape(summary.sceneName),
         level: escape(summary.levelName),
      }),
      i18n.format('WIRETAP_MARKUP.AutoWalls.Place', {
         walls: summary.walls,
         doors: summary.doors,
         windows: summary.windows,
      }),
      i18n.format('WIRETAP_MARKUP.AutoWalls.Replace', { replaced: summary.replaced }),
      i18n.localize('WIRETAP_MARKUP.AutoWalls.Others'),
      i18n.localize('WIRETAP_MARKUP.AutoWalls.Rough'),
   ];
   return lines.map((line) => `<p>${line}</p>`).join('');
}

/**
 * Ask the GM to confirm the walls. Cancel is the default button; closing the window or an abort answers false.
 * @param {AutoWallsSummary} summary - What the run is about to do.
 * @param {AbortSignal} [signal] - Closes the dialog when it aborts.
 * @param {Deps} [deps] - Foundry's dialog, localizer and HTML escaper.
 * @returns {Promise<boolean>} True when the GM chose to place the walls.
 */
export async function confirmAutoWalls(
   summary,
   signal,
   deps = {
      DialogV2: foundry.applications.api.DialogV2,
      i18n: game.i18n,
      escape: foundry.utils.escapeHTML,
   },
) {
   if (signal?.aborted) {
      return false;
   }
   /** @type {boolean | null} The dialog's answer: true, false or null for a closed window. */
   const result = await deps.DialogV2.confirm({
      window: { title: 'WIRETAP_MARKUP.AutoWalls.Title' },
      classes: [AUTO_WALLS_DIALOG_CLASS],
      position: { width: 'auto' },
      content: autoWallsDialogContent(summary, deps.i18n, deps.escape),
      yes: {
         label: 'WIRETAP_MARKUP.AutoWalls.Confirm',
         icon: 'fa-solid fa-check',
      },
      no: {
         label: 'WIRETAP_MARKUP.AutoWalls.Cancel',
         icon: 'fa-solid fa-xmark',
      },
      rejectClose: false,
      render: (event, dialog) => {
         signal?.addEventListener('abort', () => dialog.close(), { once: true });
      },
   });
   return result === true;
}
