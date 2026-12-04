import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

/** @type {number} The longest line, in characters, any tracked text file may hold. */
const MAX_COLUMNS = 120;
/** @type {string} The one tracked text file that is skipped: npm generates it (resolved URLs, integrity hashes). */
const GENERATED_FILE = 'package-lock.json';
/** @type {URL} The repository root folder. */
const ROOT = new URL('../../', import.meta.url);

/**
 * Lists the files git tracks in this repository.
 * @returns {string[]} Repository-relative paths, with forward slashes.
 */
function trackedFiles() {
   return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
}

/**
 * Finds the lines of one file that are over the limit.
 * @param {string} path - Repository-relative path of the file.
 * @returns {string[]} One 'path:line' entry per line over the limit; empty for a binary file (a file with a NUL byte).
 */
function longLines(path) {
   /** @type {Buffer} The file content. */
   const content = readFileSync(new URL(path, ROOT));
   if (content.includes(0)) {
      return [];
   }
   /** @type {string[]} The 'path:line' entries found. */
   const found = [];
   content.toString('utf8').split(/\r?\n/).forEach((line, index) => {
      if (line.length > MAX_COLUMNS) {
         found.push(`${path}:${index + 1}`);
      }
   });
   return found;
}

describe('line width', () => {
   it(`keeps every line of every tracked text file within ${MAX_COLUMNS} characters`, () => {
      /** @type {string[]} Every offending 'path:line'. */
      const offenders = trackedFiles().filter((path) => path !== GENERATED_FILE).flatMap(longLines);
      expect(offenders, `Lines over ${MAX_COLUMNS} characters:\n${offenders.join('\n')}`).toEqual([]);
   });
});
