import { describe, it, expect } from 'vitest';
import { mapEditHandler, mapEditTool } from '~/tools/mapEdit.js';
import { createDraftStore } from '~/draft/store.js';

/**
 * Build fake deps whose resolver returns the key named by the args, home level L1 of a scene with levels L1 and L2.
 * @returns {{ resolve: Function, store: object }} A resolver stub and an empty draft store.
 */
function makeDeps() {
   return {
      resolve: (args) => ({
         key: args.scene ?? 'S1.L1',
         levelId: 'L1',
         scene: {
            levels: [
               { id: 'L1' },
               { id: 'L2' },
            ],
         },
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
         links: 0,
      });
   });

   it('passes the home level and the scene level ids to the edit', async () => {
      /** @type {{ resolve: Function, store: object }} The stubbed resolver and a fresh store. */
      const deps = makeDeps();
      /** @type {object} The result of a call that adds a run, shares it with L2 and links L1 to L2. */
      const result = await mapEditHandler({ ops: [
         {
            op: 'add',
            points: [
               0,
               0,
               100,
               0,
            ],
         },
         {
            op: 'set',
            id: 'r1',
            levels: [
               'L1',
               'L2',
            ],
         },
         {
            op: 'link',
            points: [
               10,
               10,
               60,
               10,
               60,
               60,
            ],
            levels: [
               'L1',
               'L2',
            ],
         },
      ] }, {}, deps);
      expect(result).toEqual({
         applied: 3,
         created: [
            'r1',
            'k1',
         ],
         runs: 1,
         openings: 0,
         links: 1,
      });
   });

   it('refuses run levels without the home level and stores nothing', async () => {
      /** @type {{ resolve: Function, store: object }} The stubbed resolver and a fresh store. */
      const deps = makeDeps();
      await expect(mapEditHandler({ ops: [
         {
            op: 'add',
            points: [
               0,
               0,
               100,
               0,
            ],
         },
         {
            op: 'set',
            id: 'r1',
            levels: ['L2'],
         },
      ] }, {}, deps)).rejects.toThrow(/^LEVELS_INVALID/);
      expect(deps.store.get('S1.L1')).toBeUndefined();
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

   it('leaves the stored draft unchanged when a later op of the call is invalid', async () => {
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
      /** @type {object} A deep copy of the stored draft before the failing call. */
      const before = structuredClone(deps.store.get('S1.L1'));
      await expect(mapEditHandler({ ops: [
         {
            op: 'add',
            points: [
               100,
               100,
               200,
               100,
            ],
         },
         { op: 'bogus' },
      ] }, {}, deps)).rejects.toThrow(/ops\[1\]/);
      expect(deps.store.get('S1.L1')).toEqual(before);
   });

   it('extends the stored draft on a second call and continues the ids', async () => {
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
      /** @type {object} The result of the second call, which adds one more run. */
      const second = await mapEditHandler({ ops: [{
         op: 'add',
         points: [
            100,
            100,
            200,
            100,
         ],
      }] }, {}, deps);
      expect(second.created).toEqual(['r2']);
      expect(second.runs).toBe(2);
      expect(deps.store.get('S1.L1').runs).toHaveLength(2);
   });

   it('is the registered handler of the definition', () => {
      expect(mapEditTool.handler).toBe(mapEditHandler);
      expect(mapEditTool.definition.name).toBe('map_edit');
   });
});
