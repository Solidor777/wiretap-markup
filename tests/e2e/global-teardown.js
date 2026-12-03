import { chromium } from '@playwright/test';
import config from '../../playwright.config.mjs';
import { login } from './fixtures.js';
import { deleteRecordedScenes, sweepPrefixedScenes } from './scenes.js';
import { restorePendingWorldState } from './worldState.js';

/**
 * Playwright global teardown: restore any world state a spec left pending, delete the recorded scenes, then sweep the
 * scenes named with the e2e prefix. The run fails when the sweep finds a scene the run did not record.
 * @returns {Promise<void>} Resolves once the world holds no e2e scene and no pending state.
 * @throws {Error} When the sweep found a scene that was not recorded.
 */
export default async function globalTeardown() {
   await restorePendingWorldState();
   /** @type {import('@playwright/test').Browser} A headless browser used only for the cleanup. */
   const browser = await chromium.launch({ headless: true });
   try {
      /** @type {import('@playwright/test').Page} The page that logs in as the GM. */
      const page = await browser.newPage({ baseURL: config.use.baseURL });
      await login(page);
      await deleteRecordedScenes(page);
      /** @type {number} How many unrecorded scenes the sweep found. */
      const swept = await sweepPrefixedScenes(page);
      if (swept > 0) {
         throw new Error(`The teardown sweep found and deleted ${swept} e2e scene(s) the run did not record`);
      }
   } finally {
      await browser.close();
   }
}
