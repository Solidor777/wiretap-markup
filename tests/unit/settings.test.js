import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerSettings, readMergeTolerance, readWindowStyle } from '~/settings.js';

/** @type {string} The module root, two levels above this test file. */
const MODULE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Register the settings into a recording store and return the arguments of the register call of one key.
 * @param {string} key - The key the setting is registered under.
 * @returns {Array<unknown> | undefined} The arguments of that key's register call.
 */
function registeredSetting(key) {
   /** @type {Array<Array<unknown>>} The arguments of every register call. */
   const calls = [];
   registerSettings({ register: (...args) => calls.push(args) });
   return calls.find((call) => call[1] === key);
}

/**
 * Check that every language key exists in lang/en.json as a non-empty text.
 * @param {string[]} keys - The dotted language keys.
 * @returns {void}
 */
function expectLanguageKeys(keys) {
   /** @type {Record<string, unknown>} The parsed English language file. */
   const lang = JSON.parse(readFileSync(path.join(MODULE_ROOT, 'lang', 'en.json'), 'utf8'));
   for (const key of keys) {
      /** @type {unknown} The value found by walking the dotted key through the nested language file. */
      const text = key.split('.').reduce((node, part) => node?.[part], lang);
      expect(typeof text, key).toBe('string');
      expect(text.length, key).toBeGreaterThan(0);
   }
}

describe('window style setting', () => {
   it('registerSettings registers the world window style setting with mixed as the default', () => {
      expect(registeredSetting('windowStyle')).toEqual([
         'wiretap-markup',
         'windowStyle',
         expect.objectContaining({
            name: 'WIRETAP_MARKUP.Settings.WindowStyle.Name',
            hint: 'WIRETAP_MARKUP.Settings.WindowStyle.Hint',
            scope: 'world',
            config: true,
            restricted: true,
            type: String,
            default: 'mixed',
            choices: {
               clear: 'WIRETAP_MARKUP.Settings.WindowStyle.Clear',
               closeup: 'WIRETAP_MARKUP.Settings.WindowStyle.Closeup',
               mixed: 'WIRETAP_MARKUP.Settings.WindowStyle.Mixed',
            },
         }),
      ]);
   });

   it('readWindowStyle returns a stored choice and mixed for anything else', () => {
      /**
       * Read the window style from a settings object that stores one value.
       * @param {unknown} value - The stored value.
       * @returns {string} The window style read.
       */
      const read = (value) => readWindowStyle({ get: () => value });
      expect([
         read('clear'),
         read('closeup'),
         read('mixed'),
         read('bogus'),
         read(undefined),
      ]).toEqual([
         'clear',
         'closeup',
         'mixed',
         'mixed',
         'mixed',
      ]);
   });

   it('readWindowStyle reads the module setting by its scope and key', () => {
      /** @type {Array<Array<unknown>>} The arguments of every get call. */
      const calls = [];
      readWindowStyle({
         get: (...args) => {
            calls.push(args);
            return 'clear';
         },
      });
      expect(calls).toEqual([[
         'wiretap-markup',
         'windowStyle',
      ]]);
   });

   it('every language key the setting names exists in lang/en.json', () => {
      /** @type {Record<string, any>} The registered setting data. */
      const data = registeredSetting('windowStyle')[2];
      expectLanguageKeys([
         data.name,
         data.hint,
         ...Object.values(data.choices),
      ]);
   });
});

describe('merge tolerance setting', () => {
   it('registerSettings registers the world merge tolerance setting', () => {
      expect(registeredSetting('mergeTolerance')).toEqual([
         'wiretap-markup',
         'mergeTolerance',
         expect.objectContaining({
            name: 'WIRETAP_MARKUP.Settings.MergeTolerance.Name',
            hint: 'WIRETAP_MARKUP.Settings.MergeTolerance.Hint',
            scope: 'world',
            config: true,
            restricted: true,
            type: Number,
            default: 0.5,
            range: {
               min: 0,
               max: 5,
               step: 0.05,
            },
         }),
      ]);
   });

   it('readMergeTolerance returns a stored number from 0 to 5 and 0.5 for anything else', () => {
      /**
       * Read the merge tolerance from a settings object that stores one value under the module's key.
       * @param {unknown} value - The stored value.
       * @returns {number} The merge tolerance read, in grid spaces.
       */
      const read = (value) => readMergeTolerance({
         get: (scope, key) => (scope === 'wiretap-markup' && key === 'mergeTolerance' ? value : undefined),
      });
      expect([
         read(0.25),
         read(0),
         read(5),
         read(6),
         read(-1),
         read(NaN),
         read('1'),
         read(undefined),
      ]).toEqual([
         0.25,
         0,
         5,
         0.5,
         0.5,
         0.5,
         0.5,
         0.5,
      ]);
   });

   it('every language key the merge tolerance setting names exists in lang/en.json', () => {
      /** @type {Record<string, any>} The registered setting data. */
      const data = registeredSetting('mergeTolerance')[2];
      expectLanguageKeys([
         data.name,
         data.hint,
      ]);
   });
});
