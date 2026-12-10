/**
 * Page-side record and restore of what the e2e changes in the shared world: the module configuration entries of
 * `wiretap` and `wiretap-markup` and four world settings. A running record, `test/state/world-state.json`
 * (gitignored, overwritten, never deleted), lets the next run's global setup or the global teardown put the values
 * back after a killed run.
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import config from '../../playwright.config.mjs';
import { login } from './fixtures.js';
import { REPO_ROOT } from './paths.js';

/** @type {string} The running record of the prior values. */
const RECORD_FILE = path.join(REPO_ROOT, 'test', 'state', 'world-state.json');

/** @type {string[]} The modules the e2e enables. */
const MODULE_IDS = [
   'wiretap',
   'wiretap-markup',
];

/**
 * @type {string[]} The world settings the record holds, as `<namespace>.<key>`. They are read and written as stored
 * (see `readStoredSettings`), so a setting of a module that is not active yet is recorded too.
 */
const SETTING_IDS = [
   'wiretap.allowedPluginModules',
   'wiretap.mapChanges',
   'wiretap.mapDeletes',
   'wiretap-markup.windowStyle',
];

/** @type {number} The longest a stored setting may take to read back in the page, in milliseconds. */
const SETTING_POLL_MS = 1000;

/**
 * @typedef {object} WorldStateRecord
 * @property {boolean} pending - True while the recorded values still have to be restored.
 * @property {string} world - The id of the world the values belong to.
 * @property {Record<string, boolean | null>} modules - Each module's entry in `core.moduleConfiguration` before the
 * run; null when the key was absent.
 * @property {Record<string, string | null>} settings - Each setting's stored (serialized) value before the run; null
 * when no Setting document existed.
 */

/**
 * Write the running record.
 * @param {WorldStateRecord} record - The record to write.
 * @returns {void}
 */
function writeRecord(record) {
   fs.mkdirSync(path.dirname(RECORD_FILE), { recursive: true });
   fs.writeFileSync(RECORD_FILE, JSON.stringify(record, null, 3));
}

/**
 * Read the running record.
 * @returns {WorldStateRecord | undefined} The record, or undefined when none was written yet.
 */
function readRecord() {
   if (!fs.existsSync(RECORD_FILE)) {
      return undefined;
   }
   return JSON.parse(fs.readFileSync(RECORD_FILE, 'utf8'));
}

/**
 * Record the current module configuration entries and stored setting values of the world, so they can be restored
 * after a test, even after a crash. Overwrites a restored record; a record of another world that is still pending
 * holds values only that world's restore can put back, so it is left as it is and the call throws.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {Promise<void>} Resolves once the record is written.
 */
export async function recordWorldState(page) {
   /** @type {Omit<WorldStateRecord, 'pending'>} The world id and the values read in the page. */
   const found = await page.evaluate(
      ({ moduleIds, settingIds }) => {
         /** @type {Record<string, boolean>} The world's module configuration. */
         const current = game.settings.get('core', 'moduleConfiguration');
         return {
            world: game.world.id,
            modules: Object.fromEntries(
               moduleIds.map((id) => [
                  id,
                  Object.hasOwn(current, id) ? current[id] : null,
               ]),
            ),
            settings: Object.fromEntries(
               settingIds.map((id) => [
                  id,
                  game.settings.storage.get('world').getItem(id),
               ]),
            ),
         };
      },
      {
         moduleIds: MODULE_IDS,
         settingIds: SETTING_IDS,
      },
   );
   /** @type {WorldStateRecord | undefined} The record already on disk. */
   const existing = readRecord();
   if (existing?.pending && existing.world !== found.world) {
      throw new Error(
         'The world state record of world "' + existing.world + '" is still pending; restore that world before ' +
            'running against "' + found.world + '".',
      );
   }
   writeRecord({
      pending: true,
      ...found,
   });
}

/**
 * Put every recorded value back and mark the record restored: each setting whose stored value differs is written
 * back (its Setting document deleted when it was absent), then the module configuration entries (a key that was
 * absent is removed). A no-op unless the record is pending for this world, so it is safe before and after every
 * test. The page keeps the modules' code loaded until it reloads.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {Promise<void>} Resolves once the stored values equal the recorded ones.
 */
export async function restoreWorldState(page) {
   /** @type {WorldStateRecord | undefined} The parsed running record. */
   const record = readRecord();
   if (!record?.pending || record.world !== (await page.evaluate(() => game.world.id))) {
      return;
   }
   await page.evaluate(async ({ modules, settings }) => {
      for (const [id, recorded] of Object.entries(settings)) {
         /** @type {WorldSettings} The world settings collection. */
         const storage = game.settings.storage.get('world');
         if (storage.getItem(id) === recorded) {
            continue;
         }
         /** @type {Setting | undefined} The stored Setting document. */
         const document = storage.getSetting(id);
         if (recorded === null) {
            await document.delete();
         } else if (document) {
            await document.update({ value: recorded });
         } else {
            await Setting.implementation.create({
               key: id,
               value: recorded,
            });
         }
      }
      /** @type {Record<string, boolean>} The module configuration with the recorded entries. */
      const next = { ...game.settings.get('core', 'moduleConfiguration') };
      for (const [id, prior] of Object.entries(modules)) {
         if (prior === null) {
            delete next[id];
         } else {
            next[id] = prior;
         }
      }
      if (JSON.stringify(next) !== JSON.stringify(game.settings.get('core', 'moduleConfiguration'))) {
         await game.settings.set('core', 'moduleConfiguration', next);
      }
   }, record);
   writeRecord({
      ...record,
      pending: false,
   });
}

/**
 * Restore a pending record from a headless browser of its own, for the global setup (a killed run) and the global
 * teardown. Launches nothing when no record is pending.
 * @returns {Promise<void>} Resolves once any pending record is restored or found to belong to another world.
 */
export async function restorePendingWorldState() {
   if (!readRecord()?.pending) {
      return;
   }
   /** @type {import('@playwright/test').Browser} A headless browser used only for this restore. */
   const browser = await chromium.launch({ headless: true });
   try {
      /** @type {import('@playwright/test').Page} The page that logs in as the GM. */
      const page = await browser.newPage({ baseURL: config.use.baseURL });
      await login(page);
      await restoreWorldState(page);
   } finally {
      await browser.close();
   }
}

/**
 * Enable `wiretap` and `wiretap-markup` the way Foundry's module management does (one `game.settings.set` of
 * `core.moduleConfiguration`, read: `client/applications/sidebar/apps/module-management.mjs:504-507`), reload so
 * Foundry loads their code, then wait until the world is ready and Wiretap's bridge is identified.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {Promise<void>} Resolves once the reloaded world is ready, both modules are active and the bridge is
 * identified.
 */
export async function enableModules(page) {
   await page.evaluate(async (ids) => {
      /** @type {Record<string, boolean>} The module configuration with the modules enabled. */
      const next = { ...game.settings.get('core', 'moduleConfiguration') };
      for (const id of ids) {
         next[id] = true;
      }
      await game.settings.set('core', 'moduleConfiguration', next);
   }, MODULE_IDS);
   await page.reload();
   await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 60_000 });
   await expect
      .poll(() => page.evaluate(() => game.modules.get('wiretap')?.api?.bridge?.identified), {
         timeout: SETTING_POLL_MS,
      })
      .toBe(true);
}

/**
 * Make the page's bridge endpoint an agent endpoint. A tool that needs the DOM routes only to a DOM-capable endpoint
 * of the agent kind, and the page identifies as a human endpoint until its client-scope `wiretap.endpointKind`
 * setting says otherwise. The setting lives in the browser's own storage, so it ends with the test's browser context
 * and needs no record. Waits until Wiretap's bridge has identified again.
 * @param {import('@playwright/test').Page} page - The logged-in GM page, with Wiretap active.
 * @returns {Promise<void>} Resolves once the endpoint is identified as an agent.
 */
export async function useAgentEndpoint(page) {
   await useEndpointKind(page, 'agent');
}

/**
 * Make the page's bridge endpoint a human endpoint again. Wiretap picks the approval route from the same
 * `wiretap.endpointKind` setting at each request: an agent client asks the MCP client through the sidecar, and only
 * a human client opens the approval window. A tool that does not need the DOM still routes to a human endpoint.
 * @param {import('@playwright/test').Page} page - The logged-in GM page, with Wiretap active.
 * @returns {Promise<void>} Resolves once the endpoint is identified as a human endpoint.
 */
export async function useHumanEndpoint(page) {
   await useEndpointKind(page, 'human');
}

/**
 * Set the page's client-scope `wiretap.endpointKind` setting and wait until Wiretap's bridge has identified again
 * with that kind (the setting's change handler re-sends the identify).
 * @param {import('@playwright/test').Page} page - The logged-in GM page, with Wiretap active.
 * @param {'agent' | 'human'} kind - Which endpoint the page identifies as: an agent runner's or a person's tab.
 * @returns {Promise<void>} Resolves once the endpoint is identified.
 */
async function useEndpointKind(page, kind) {
   await setSetting(page, 'wiretap', 'endpointKind', kind);
   await expect
      .poll(() => page.evaluate(() => game.modules.get('wiretap').api.bridge.identified), {
         timeout: SETTING_POLL_MS,
      })
      .toBe(true);
}

/**
 * Set a setting and wait until it reads back as the value in the page.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} namespace - The setting namespace, a module id.
 * @param {string} key - The key of the setting inside its namespace.
 * @param {unknown} value - The value to store.
 * @returns {Promise<void>} Resolves once the setting reads the value.
 */
export async function setSetting(page, namespace, key, value) {
   await page.evaluate(([ns, name, stored]) => game.settings.set(ns, name, stored), [
      namespace,
      key,
      value,
   ]);
   await expect
      .poll(() => page.evaluate(([ns, name]) => game.settings.get(ns, name), [
         namespace,
         key,
      ]), {
         timeout: SETTING_POLL_MS,
      })
      .toEqual(value);
}
