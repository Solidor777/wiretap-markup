import { MODULE_ID, SETTING_WINDOW_STYLE, WINDOW_STYLES, WINDOW_STYLE_DEFAULT } from '~/constants.js';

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
