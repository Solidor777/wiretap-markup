import path from 'path';
import { fileURLToPath } from 'url';
import { adaptToLoad } from './scripts/lib/testWorkers.mjs';

/** @type {string} Directory containing this config file. */
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default async () => ({
   resolve: {
      alias: {
         '~/': `${path.resolve(__dirname, 'src')}/`,
      },
   },
   test: {
      environment: 'node',
      globals: true,
      include: ['tests/unit/**/*.test.js'],
      maxWorkers: await adaptToLoad(),
      // The limit stops a hung test. It is wide because a run yields to other programs, and on a busy machine a test
      // that starts a process (a PTY, PowerShell, a server) can pass vitest's default of 5 seconds.
      testTimeout: 20_000,
   },
});
