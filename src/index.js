import { registerSettings } from '~/settings.js';
import { registerMarkup } from '~/tools/register.js';

Hooks.once('init', () => registerSettings());
Hooks.once('wiretap.registerTools', (api) => registerMarkup(api));
