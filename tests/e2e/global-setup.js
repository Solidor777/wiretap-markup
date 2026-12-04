import { execSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import config from '../../playwright.config.mjs';
import { login } from './fixtures.js';
import { REPO_ROOT, WIRETAP_ROOT } from './paths.js';
import { sweepPrefixedScenes } from './scenes.js';
import { writeSyntheticMap } from './syntheticMap.js';
import { restorePendingWorldState } from './worldState.js';

/**
 * Playwright global setup: build Wiretap and this module (production builds) and check that the files each
 * `module.json` names exist, write the synthetic test map, restore any world state a killed run left pending and delete
 * the scenes a killed run left. Each spec file starts its own Wiretap sidecar, so the sidecar is not started here.
 * @returns {Promise<void>} Resolves once both builds exist, the map is written and the world holds no leftover.
 */
export default async function globalSetup() {
   execSync('npm run build', {
      cwd: WIRETAP_ROOT,
      stdio: 'inherit',
   });
   execSync('npm run check:build', {
      cwd: WIRETAP_ROOT,
      stdio: 'inherit',
   });
   execSync('npm run build', {
      cwd: REPO_ROOT,
      stdio: 'inherit',
   });
   execSync('npm run check:build', {
      cwd: REPO_ROOT,
      stdio: 'inherit',
   });
   writeSyntheticMap();
   await restorePendingWorldState();
   /** @type {import('@playwright/test').Browser} A headless browser used only for the sweep. */
   const browser = await chromium.launch({ headless: true });
   try {
      /** @type {import('@playwright/test').Page} The page that logs in as the GM. */
      const page = await browser.newPage({ baseURL: config.use.baseURL });
      await login(page);
      await sweepPrefixedScenes(page);
   } finally {
      await browser.close();
   }
}
