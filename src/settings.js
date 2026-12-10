import {
   MERGE_TOLERANCE_DEFAULT,
   MERGE_TOLERANCE_MAX,
   MODULE_ID,
   SETTING_MERGE_TOLERANCE,
   SETTING_WINDOW_STYLE,
   WINDOW_STYLES,
   WINDOW_STYLE_DEFAULT,
} from '~/constants.js';

/**
 * Register the module's world settings.
 * @param {{ register: Function }} [settings] - The settings store; Foundry's `game.settings` by default.
 * @returns {void}
 */
export function registerSettings(settings = game.settings) {
   settings.register(MODULE_ID, SETTING_WINDOW_STYLE, {
      name: 'WIRETAP_MARKUP.Settings.WindowStyle.Name',
      hint: 'WIRETAP_MARKUP.Settings.WindowStyle.Hint',
      scope: 'world',
      config: true,
      restricted: true,
      type: String,
      choices: {
         clear: 'WIRETAP_MARKUP.Settings.WindowStyle.Clear',
         closeup: 'WIRETAP_MARKUP.Settings.WindowStyle.Closeup',
         mixed: 'WIRETAP_MARKUP.Settings.WindowStyle.Mixed',
      },
      default: WINDOW_STYLE_DEFAULT,
   });
   settings.register(MODULE_ID, SETTING_MERGE_TOLERANCE, {
      name: 'WIRETAP_MARKUP.Settings.MergeTolerance.Name',
      hint: 'WIRETAP_MARKUP.Settings.MergeTolerance.Hint',
      scope: 'world',
      config: true,
      restricted: true,
      type: Number,
      range: {
         min: 0,
         max: MERGE_TOLERANCE_MAX,
         step: 0.05,
      },
      default: MERGE_TOLERANCE_DEFAULT,
   });
}

/**
 * Read the Default window style: the stored value when it is a known choice, else the default.
 * @param {{ get: Function }} [settings] - The settings store; Foundry's `game.settings` by default.
 * @returns {string} One of `clear`, `closeup` or `mixed`.
 */
export function readWindowStyle(settings = game.settings) {
   /** @type {unknown} The stored value. */
   const stored = settings.get(MODULE_ID, SETTING_WINDOW_STYLE);
   return WINDOW_STYLES.includes(stored) ? stored : WINDOW_STYLE_DEFAULT;
}

/**
 * Read the Merge tolerance: the stored value when it is a finite number from 0 to the maximum, else the default.
 * @param {{ get: Function }} [settings] - The settings store; Foundry's `game.settings` by default.
 * @returns {number} The tolerance in grid spaces, 0 to 5.
 */
export function readMergeTolerance(settings = game.settings) {
   /** @type {unknown} The stored value. */
   const stored = settings.get(MODULE_ID, SETTING_MERGE_TOLERANCE);
   return Number.isFinite(stored) && stored >= 0 && stored <= MERGE_TOLERANCE_MAX ? stored : MERGE_TOLERANCE_DEFAULT;
}
