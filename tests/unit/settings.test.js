import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerSettings, readWindowStyle } from '~/settings.js';

/** @type {string} The module root, two levels above this test file. */
const MODULE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('window style setting', () => {
   it('registerSettings registers the world window style setting with mixed as the default', () => {
      /** @type {Array<Array<unknown>>} The arguments of every register call. */
      const calls = [];
      registerSettings({ register: (...args) => calls.push(args) });
      expect(calls).toEqual([
         [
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
         ],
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
      /** @type {Record<string, unknown>} The parsed English language file. */
      const lang = JSON.parse(readFileSync(path.join(MODULE_ROOT, 'lang', 'en.json'), 'utf8'));
      /** @type {Array<Array<unknown>>} The arguments of every register call. */
      const calls = [];
      registerSettings({ register: (...args) => calls.push(args) });
      /** @type {Record<string, any>} The registered setting data. */
      const data = calls[0][2];
      /** @type {string[]} Every language key the setting names. */
      const keys = [
         data.name,
         data.hint,
         ...Object.values(data.choices),
      ];
      for (const key of keys) {
         /** @type {unknown} The value found by walking the dotted key through the nested language file. */
         const text = key.split('.').reduce((node, part) => node?.[part], lang);
         expect(typeof text, key).toBe('string');
         expect(text.length, key).toBeGreaterThan(0);
      }
   });
});
