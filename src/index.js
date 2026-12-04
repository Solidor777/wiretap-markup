import { MODULE_ID } from '~/constants.js';
import { autoWalls } from '~/auto/autoWalls.js';
import { addAutoWallsTool } from '~/auto/controls.js';
import { registerSettings } from '~/settings.js';
import { registerMarkup } from '~/tools/register.js';

Hooks.once('init', () => {
   registerSettings();
   game.modules.get(MODULE_ID).api = Object.freeze({ autoWalls });
});
Hooks.on('getSceneControlButtons', (controls) => addAutoWallsTool(controls));
Hooks.once('wiretap.registerTools', (api) => registerMarkup(api));
