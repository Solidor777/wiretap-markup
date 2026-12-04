// @vitest-environment node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
   RELEASE_DIST_FILES,
   findMissingBuildFiles,
   findUnexpectedDistFiles,
} from '../../scripts/lib/moduleBuildCheck.mjs';

/** @type {string} The module root. */
const MODULE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** @type {number} Counter that makes each scratch root unique inside one run. */
let counter = 0;

/**
 * Create a unique scratch module root under the gitignored `test/tmp/` holding a manifest and the given files.
 * @param {object} manifest - The `module.json` content.
 * @param {string[]} files - Paths, relative to the root, of the files to create.
 * @returns {string} The scratch root.
 */
function scratchModule(manifest, files) {
   counter += 1;
   /** @type {string} The unique root; `test/tmp/` itself is created when a clean checkout does not have it yet. */
   const root = path.join(MODULE_ROOT, 'test', 'tmp', `build-${Date.now()}-${process.pid}-${counter}`);
   mkdirSync(root, { recursive: true });
   writeFileSync(path.join(root, 'module.json'), JSON.stringify(manifest));
   for (const file of files) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), '');
   }
   return root;
}

describe('module.json build paths', () => {
   it('points esmodules into dist/, where the build writes', () => {
      /** @type {{ esmodules: string[] }} The shipped manifest. */
      const manifest = JSON.parse(readFileSync(path.join(MODULE_ROOT, 'module.json'), 'utf8'));
      expect(manifest.esmodules).toEqual(['dist/index.js']);
   });

   it('reports nothing missing when every named file exists', () => {
      const root = scratchModule({ esmodules: ['dist/index.js'] }, ['dist/index.js']);
      expect(findMissingBuildFiles(root)).toEqual([]);
   });

   it('names an esmodules file that does not exist', () => {
      const root = scratchModule({ esmodules: [
         'dist/index.js',
         'dist/other.js',
      ] }, ['dist/index.js']);
      expect(findMissingBuildFiles(root)).toEqual(['dist/other.js']);
   });

   it('tolerates a manifest with no esmodules list', () => {
      expect(findMissingBuildFiles(scratchModule({}, []))).toEqual([]);
   });
});

describe('release check of dist/', () => {
   it('allows exactly the production build files', () => {
      expect(RELEASE_DIST_FILES).toEqual([
         'index.js',
         'index.js.map',
      ]);
   });

   it('passes with only index.js and index.js.map', () => {
      const root = scratchModule({}, [
         'dist/index.js',
         'dist/index.js.map',
      ]);
      expect(findUnexpectedDistFiles(root)).toEqual([]);
   });

   it('names dist/extra.js', () => {
      const root = scratchModule({}, [
         'dist/index.js',
         'dist/index.js.map',
         'dist/extra.js',
      ]);
      expect(findUnexpectedDistFiles(root)).toEqual(['extra.js']);
   });

   it('reports nothing when dist/ does not exist (the missing-file check covers that)', () => {
      expect(findUnexpectedDistFiles(scratchModule({}, []))).toEqual([]);
   });
});
