import { describe, it, expect } from 'vitest';
import { AUTO_WALLS_TIMEOUT_MAX_MS, mapAutoWallsHandler, mapAutoWallsTool } from '~/tools/mapAutoWalls.js';

/**
 * Build a fake Wiretap core that records the calls made.
 * @returns {{ core: object, calls: { name: string, args: object }[] }} The core and its recorded calls.
 */
function makeCore() {
   /** @type {{ name: string, args: object }[]} The calls made, in order. */
   const calls = [];
   return {
      calls,
      core: {
         createDocuments: async (args) => {
            calls.push({
               name: 'createDocuments',
               args,
            });
         },
         deleteDocuments: async (args) => {
            calls.push({
               name: 'deleteDocuments',
               args,
            });
         },
      },
   };
}

describe('map_auto_walls handler', () => {
   it('runs auto walls with the dialog, the call signal and a ctx.core writer', async () => {
      /** @type {{ core: object, calls: object[] }} The fake core. */
      const { core, calls } = makeCore();
      /** @type {AbortSignal} The call's signal. */
      const signal = new AbortController().signal;
      /** @type {{ options: object, deps: object }[]} What the fake run received. */
      const seen = [];
      /** @type {object} The fake dependencies. */
      const deps = {
         base: () => ({ isGM: true }),
         run: async (options, runDeps) => {
            seen.push({
               options,
               deps: runDeps,
            });
            return { placed: 3 };
         },
      };
      await mapAutoWallsHandler({
         scene: 'S1',
         level: 'L1',
         region: [
            0,
            0,
            10,
            10,
         ],
         timeoutMs: 5000,
      }, {
         core,
         signal,
      }, deps);
      expect(seen[0].options).toEqual({
         sceneId: 'S1',
         levelId: 'L1',
         region: [
            0,
            0,
            10,
            10,
         ],
         confirm: true,
      });
      expect(seen[0].deps.signal).toBe(signal);
      expect(seen[0].deps.isGM).toBe(true);
      await seen[0].deps.writer({ scene: { uuid: 'Scene.S1' } }, 'why').remove([{ uuid: 'Scene.S1.Wall.w1' }]);
      expect(calls).toEqual([
         {
            name: 'deleteDocuments',
            args: {
               uuids: ['Scene.S1.Wall.w1'],
               reason: 'why',
            },
         },
      ]);
   });

   it('returns the summary, or { cancelled: true } when the GM cancels', async () => {
      /** @type {{ core: object }} The fake core. */
      const { core } = makeCore();
      /** @type {object} The context. */
      const ctx = {
         core,
         signal: new AbortController().signal,
      };
      /** @type {object} The summary a run returns. */
      const summary = { placed: 2 };
      expect(await mapAutoWallsHandler({}, ctx, {
         base: () => ({}),
         run: async () => summary,
      })).toBe(summary);
      expect(await mapAutoWallsHandler({}, ctx, {
         base: () => ({}),
         run: async () => null,
      })).toEqual({ cancelled: true });
   });
});

describe('map_auto_walls definition', () => {
   it('is an api, mutating tool with region and timeoutMs and no confirm argument', () => {
      expect(mapAutoWallsTool.definition).toMatchObject({
         name: 'map_auto_walls',
         requires: 'api',
         mutates: true,
      });
      expect(Object.keys(mapAutoWallsTool.definition.inputSchema.properties))
         .toEqual([
            'scene',
            'level',
            'region',
            'timeoutMs',
         ]);
      expect(mapAutoWallsTool.definition.inputSchema.properties.timeoutMs).toEqual({
         type: 'integer',
         minimum: 1000,
         maximum: 600000,
      });
      expect(AUTO_WALLS_TIMEOUT_MAX_MS).toBe(600000);
      expect(mapAutoWallsTool.definition.description).toMatch(/^Only when the user asks for auto walls/);
      expect(mapAutoWallsTool.handler).toBe(mapAutoWallsHandler);
   });
});
