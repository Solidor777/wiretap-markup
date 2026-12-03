import { describe, it, expect } from 'vitest';
import { mapEditHandler, mapEditTool } from '~/tools/mapEdit.js';
import { createDraftStore } from '~/draft/store.js';

/**
 * Build fake deps whose resolver returns the key named by the args.
 * @returns {{ resolve: Function, store: object }} A resolver stub and an empty draft store.
 */
function makeDeps() {
   return {
      resolve: (args) => ({
         key: args.scene ?? 'S1.L1',
         canvasSize: {
            width: 1500,
            height: 1200,
         },
         gridSize: 50,
      }),
      store: createDraftStore(),
   };
}

describe('map_edit', () => {
   it('starts a trace draft when none exists and returns the counts', async () => {
      /** @type {{ resolve: Function, store: object }} The stubbed resolver and a fresh store. */
      const deps = makeDeps();
      expect(await mapEditHandler({ ops: [{
         op: 'add',
         points: [
            300,
            300,
            600,
            300,
         ],
      }] }, {}, deps)).toEqual({
         applied: 1,
         created: ['r1'],
         runs: 1,
         openings: 0,
      });
      expect(deps.store.get('S1.L1').source).toBe('trace');
   });

   it('keeps a separate draft per scene and level key', async () => {
      /** @type {{ resolve: Function, store: object }} The stubbed resolver and a fresh store. */
      const deps = makeDeps();
      await mapEditHandler({ ops: [{
         op: 'add',
         points: [
            300,
            300,
            600,
            300,
         ],
      }] }, {}, deps);
      await mapEditHandler({
         scene: 'S2.L1',
         ops: [{
            op: 'add',
            points: [
               100,
               100,
               200,
               100,
            ],
         }],
      }, {}, deps);
      expect(deps.store.get('S1.L1').runs).toHaveLength(1);
      expect(deps.store.get('S2.L1').runs).toHaveLength(1);
      expect(deps.store.get('S1.L1')).not.toBe(deps.store.get('S2.L1'));
   });

   it('is the registered handler of the definition', () => {
      expect(mapEditTool.handler).toBe(mapEditHandler);
      expect(mapEditTool.definition.name).toBe('map_edit');
   });
});
