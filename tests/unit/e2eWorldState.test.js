import { beforeEach, describe, expect, it, vi } from 'vitest';

/** @type {Map<string, string>} The in-memory files the mocked `node:fs` serves. */
const files = new Map();

vi.mock('node:fs', () => {
   return {
      default: {
         existsSync: (file) => files.has(file),
         readFileSync: (file) => files.get(file),
         writeFileSync: (file, text) => {
            files.set(file, text);
         },
         mkdirSync: () => undefined,
      },
   };
});
vi.mock('@playwright/test', () => ({
   chromium: {},
   expect: {},
}));
vi.mock('../e2e/fixtures.js', () => ({ login: vi.fn() }));
vi.mock('../../playwright.config.mjs', () => ({ default: { use: { baseURL: 'http://127.0.0.1:30000' } } }));

const { recordWorldState } = await import('../e2e/worldState.js');

/**
 * Make a page whose `evaluate` returns the values a world would report.
 * @param {string} world - The id of the world the fake page belongs to.
 * @returns {{ evaluate: () => Promise<object> }} A page object whose `evaluate` resolves to fixed world values.
 */
function fakePage(world) {
   return {
      evaluate: async () => ({
         world,
         modules: { wiretap: true },
         settings: { 'wiretap.mapDeletes': '"ask"' },
      }),
   };
}

/**
 * Read the one record file the mock holds.
 * @returns {{ pending: boolean, world: string }} The parsed record.
 */
function storedRecord() {
   return JSON.parse([...files.values()][0]);
}

describe('recordWorldState', () => {
   beforeEach(() => {
      files.clear();
   });

   it('writes a pending record when none exists', async () => {
      await recordWorldState(fakePage('test-a'));
      expect(storedRecord()).toMatchObject({
         pending: true,
         world: 'test-a',
      });
   });

   it('replaces a restored record of another world', async () => {
      await recordWorldState(fakePage('test-a'));
      files.set([...files.keys()][0], JSON.stringify({
         pending: false,
         world: 'test-a',
      }));
      await recordWorldState(fakePage('test-b'));
      expect(storedRecord()).toMatchObject({
         pending: true,
         world: 'test-b',
      });
   });

   it('refuses to overwrite a pending record of another world and leaves it as it was', async () => {
      await recordWorldState(fakePage('test-a'));
      /** @type {string} The record text before the second call. */
      const before = [...files.values()][0];
      await expect(recordWorldState(fakePage('test-b'))).rejects.toThrow('test-a');
      expect([...files.values()][0]).toBe(before);
   });
});
