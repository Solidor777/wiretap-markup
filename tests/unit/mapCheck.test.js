import { describe, it, expect } from 'vitest';
import { mapCheckHandler, mapCheckTool } from '~/tools/mapCheck.js';
import { createDraftStore } from '~/draft/store.js';

/**
 * Build fake deps with a fixed target and window style.
 * @returns {{ resolve: Function, store: object, readWindowStyle: Function }} The stubs and an empty store.
 */
function makeDeps() {
   return {
      resolve: () => ({
         key: 'S1.L1',
         rect: {
            x: 0,
            y: 0,
            width: 1000,
            height: 1000,
         },
         gridSize: 50,
      }),
      store: createDraftStore(),
      readWindowStyle: () => 'mixed',
   };
}

describe('map_check', () => {
   it('refuses with DRAFT_EMPTY when there is no draft', async () => {
      await expect(mapCheckHandler({}, {}, makeDeps())).rejects.toThrow(/^DRAFT_EMPTY/);
   });

   it('returns the report with the window style', async () => {
      /** @type {{ resolve: Function, store: object, readWindowStyle: Function }} Deps, store filled below. */
      const deps = makeDeps();
      deps.store.set('S1.L1', {
         runs: [
            {
               id: 'r1',
               kind: 'wall',
               points: [
                  200,
                  500,
                  400,
                  500,
               ],
               openings: [{
                  id: 'o1',
                  from: 80,
                  to: 120,
                  kind: 'unknown',
               }],
            },
         ],
         nextRun: 2,
         nextOpening: 2,
         source: 'draft',
      });
      /** @type {object} The tool result: the issue rows plus the window style. */
      const result = await mapCheckHandler({}, {}, deps);
      expect(result.issues[0]).toEqual([
         'unknown',
         'o1',
      ]);
      expect(result.windowStyle).toBe('mixed');
      expect(result.counts.unknown).toBe(1);
   });

   it('is the registered handler of the definition', () => {
      expect(mapCheckTool.handler).toBe(mapCheckHandler);
      expect(mapCheckTool.definition.name).toBe('map_check');
      expect(mapCheckTool.definition.mutates).toBe(false);
   });
});
