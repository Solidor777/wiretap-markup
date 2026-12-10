import { describe, it, expect } from 'vitest';
import { mapCheckHandler, mapCheckTool } from '~/tools/mapCheck.js';
import { createDraftStore } from '~/draft/store.js';

/**
 * Build fake deps with a fixed target (level L1 of scene S1, which has levels L1 and L2 and no walls), window style
 * and merge tolerance.
 * @returns {{ resolve: Function, store: object, readWindowStyle: Function, readMergeTolerance: Function }} The stubs
 * and an empty store.
 */
function makeDeps() {
   return {
      resolve: () => ({
         key: 'S1.L1',
         sceneId: 'S1',
         levelId: 'L1',
         scene: {
            levels: [
               { id: 'L1' },
               { id: 'L2' },
            ],
            walls: [],
         },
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
      readMergeTolerance: () => 0.5,
   };
}

/**
 * Build a draft of wall runs and links.
 * @param {import('~/draft/model.js').Run[]} runs - The runs the draft holds.
 * @param {import('~/draft/model.js').Link[]} [links] - The links, none by default.
 * @returns {import('~/draft/model.js').Draft} The draft with fresh id counters.
 */
function draftOf(runs, links = []) {
   return {
      runs,
      links,
      nextRun: runs.length + 1,
      nextOpening: 10,
      nextLink: links.length + 1,
   };
}

/**
 * Build a straight wall run with no openings.
 * @param {string} id - The run id.
 * @param {number} y - The y of the run from x 0 to x 500, in scene px.
 * @returns {import('~/draft/model.js').Run} The run.
 */
function flatWall(id, y) {
   return {
      id,
      kind: 'wall',
      points: [
         0,
         y,
         500,
         y,
      ],
      openings: [],
   };
}

describe('map_check', () => {
   it('refuses with DRAFT_EMPTY when there is no draft', async () => {
      await expect(mapCheckHandler({}, {}, makeDeps())).rejects.toThrow(/^DRAFT_EMPTY/);
   });

   it('refuses with DRAFT_EMPTY only when the draft holds no run and no link', async () => {
      /** @type {ReturnType<typeof makeDeps>} Deps, store filled below. */
      const deps = makeDeps();
      deps.store.set('S1.L1', draftOf([]));
      await expect(mapCheckHandler({}, {}, deps)).rejects.toThrow(/^DRAFT_EMPTY/);
      deps.store.set('S1.L1', draftOf([], [{
         id: 'k1',
         points: [
            100,
            100,
            200,
            100,
            200,
            200,
         ],
         levels: [
            'L1',
            'L2',
         ],
         kind: 'stairs',
      }]));
      await expect(mapCheckHandler({}, {}, deps)).resolves.toMatchObject({ windowStyle: 'mixed' });
   });

   it('passes the other drafts of the scene, the scene level ids and the tolerance in scene px', async () => {
      /** @type {ReturnType<typeof makeDeps>} Deps holding S1.L1, S1.L2 and S2.L1; 0.5 spaces of 50 px is 25 px. */
      const deps = makeDeps();
      deps.store.set('S1.L1', draftOf([flatWall('r1', 0)]));
      deps.store.set('S1.L2', draftOf([flatWall('r7', 20)]));
      deps.store.set('S2.L1', draftOf([flatWall('r9', 0)]));
      /** @type {object} The result with a 25 px tolerance: r7 lies 20 px from r1. */
      const near = await mapCheckHandler({}, {}, deps);
      expect(near.issues).toContainEqual([
         'shared',
         'r1',
         'L2',
         'r7',
      ]);
      expect(near.counts.shared).toBe(1);
      deps.readMergeTolerance = () => 0.3;
      /** @type {object} The result with a 15 px tolerance. */
      const far = await mapCheckHandler({}, {}, deps);
      expect(far.counts.shared).toBe(0);
   });

   it('checks links against the scene level ids and the committed walls of each level', async () => {
      /** @type {ReturnType<typeof makeDeps>} Deps whose scene holds wall W1 on level L2 only; run r1 lies apart. */
      const deps = makeDeps();
      /** @type {object} The resolved target, kept so its scene can hold a committed wall. */
      const target = deps.resolve();
      target.scene.walls = [{
         id: 'W1',
         c: [
            150,
            50,
            150,
            250,
         ],
         move: 20,
         door: 0,
         levels: new Set(['L2']),
      }];
      deps.resolve = () => target;
      deps.store.set('S1.L1', draftOf([flatWall('r1', 900)], [
         {
            id: 'k1',
            points: [
               100,
               100,
               200,
               100,
               200,
               200,
               100,
               200,
            ],
            levels: [
               'L1',
               'L2',
            ],
            kind: 'stairs',
         },
         {
            id: 'k2',
            points: [
               600,
               600,
               700,
               600,
               700,
               700,
               600,
               700,
            ],
            levels: [
               'L1',
               'LX',
            ],
            kind: 'stairs',
         },
      ]));
      /** @type {object} The result: k2 names a level the scene lacks; W1 crosses k1 on L2. */
      const result = await mapCheckHandler({}, {}, deps);
      expect(result.issues).toContainEqual([
         'link-levels',
         'k2',
      ]);
      expect(result.issues).not.toContainEqual([
         'link-levels',
         'k1',
      ]);
      expect(result.counts['link-levels']).toBe(1);
      expect(result.issues).toContainEqual([
         'link-wall',
         'k1',
         'L2',
         'W1',
      ]);
      expect(result.counts['link-wall']).toBe(1);
   });

   it('returns the report with the window style', async () => {
      /** @type {ReturnType<typeof makeDeps>} Deps, store filled below. */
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
         links: [],
         nextRun: 2,
         nextOpening: 2,
         nextLink: 1,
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
