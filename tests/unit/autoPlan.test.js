import { describe, it, expect } from 'vitest';
import { earlierAutoWalls, openingsAsGaps, planAutoWalls } from '~/auto/autoPlan.js';

/**
 * Build a fake wall document.
 * @param {string} id - The id the wall document gets.
 * @param {object | undefined} flag - The `wiretap-markup` flag value, or undefined for a hand-made wall.
 * @param {number[]} c - The wall ends.
 * @param {string[]} [levels] - The levels the wall holds.
 * @returns {object} A wall with levels and flags.
 */
function makeWall(id, flag, c, levels = ['L1']) {
   return {
      id,
      c,
      levels: new Set(levels),
      flags: flag === undefined ? {} : { 'wiretap-markup': flag },
   };
}

/**
 * Build a target over a scene holding the walls.
 * @param {object[]} walls - The scene's walls.
 * @returns {object} A target for level L1.
 */
function makeTarget(walls) {
   return {
      scene: {
         walls,
         levels: [
            { id: 'L1' },
            { id: 'L2' },
         ],
      },
      levelId: 'L1',
      gridSize: 50,
      distance: 5,
   };
}

/**
 * Build a draft with one wall run holding openings of the given kinds.
 * @param {string[]} kinds - The opening kinds, each 10 px wide in order.
 * @returns {object} A draft of wall runs.
 */
function makeDraft(kinds) {
   return {
      runs: [
         {
            id: 'r1',
            kind: 'wall',
            points: [
               0,
               0,
               1000,
               0,
            ],
            openings: kinds.map((kind, i) => ({
               id: `o${i + 1}`,
               from: 100 + i * 100,
               to: 110 + i * 100,
               kind,
            })),
         },
      ],
      nextRun: 2,
      nextOpening: kinds.length + 1,
      source: 'draft',
   };
}

describe('openingsAsGaps', () => {
   it('turns unknown openings into gaps and leaves the input alone', () => {
      /** @type {object} The input draft. */
      const draft = makeDraft([
         'unknown',
         'door',
      ]);
      /** @type {object} The converted copy. */
      const copy = openingsAsGaps(draft);
      expect(copy.runs[0].openings.map((o) => o.kind)).toEqual([
         'gap',
         'door',
      ]);
      expect(draft.runs[0].openings[0].kind).toBe('unknown');
      expect(copy).not.toBe(draft);
   });
});

describe('earlierAutoWalls', () => {
   /** @type {object[]} The scene walls: auto inside, auto outside, auto on L2, a commit wall and a hand-made wall. */
   const walls = [
      makeWall('in', { source: 'auto', run: 'r1' }, [
         10,
         10,
         50,
         50,
      ]),
      makeWall('out', { source: 'auto', run: 'r2' }, [
         10,
         10,
         500,
         50,
      ]),
      makeWall('other', { source: 'auto', run: 'r3' }, [
         10,
         10,
         50,
         50,
      ], ['L2']),
      makeWall('commit', { run: 'r4' }, [
         10,
         10,
         50,
         50,
      ]),
      makeWall('hand', undefined, [
         10,
         10,
         50,
         50,
      ]),
   ];

   it('keeps only auto walls of the level, inside the region when one is given', () => {
      /** @type {object} The scene the plan reads its walls from. */
      const scene = makeTarget(walls).scene;
      expect(earlierAutoWalls(scene, 'L1').map((w) => w.id)).toEqual([
         'in',
         'out',
      ]);
      expect(
         earlierAutoWalls(scene, 'L1', {
            x: 10,
            y: 10,
            width: 40,
            height: 40,
         }).map((w) => w.id),
      ).toEqual(['in']);
   });

   it('earlierAutoWalls never lists a map_commit wall, shared or not', () => {
      /** @type {object} A scene with an auto wall and map_commit walls of home L1 on two levels and on every level. */
      const scene = makeTarget([
         makeWall('auto', { source: 'auto', run: 'r1' }, [
            10,
            10,
            50,
            50,
         ]),
         makeWall('shared', {
            home: 'L1',
            run: 'r1',
         }, [
            10,
            10,
            50,
            50,
         ], [
            'L1',
            'L2',
         ]),
         makeWall('every', {
            home: 'L1',
            run: 'r1',
         }, [
            10,
            10,
            50,
            50,
         ], []),
      ]).scene;
      expect(earlierAutoWalls(scene, 'L1').map((w) => w.id)).toEqual(['auto']);
   });
});

describe('planAutoWalls', () => {
   it('marks the data as auto, counts gaps and counts no doors or windows', () => {
      /** @type {object} The draft: door, secret, window and unknown openings. */
      const draft = makeDraft([
         'door',
         'secret',
         'window',
         'unknown',
      ]);
      /** @type {object} The plan for an empty scene. */
      const plan = planAutoWalls(makeTarget([]), draft, { windowStyle: 'clear' });
      expect(plan).not.toHaveProperty('doors');
      expect(plan).not.toHaveProperty('windows');
      expect(plan.gaps).toBe(1);
      expect(plan.earlier).toEqual([]);
      expect(plan.data.length).toBeGreaterThan(0);
      expect(plan.data.every((wall) => wall.flags['wiretap-markup'].source === 'auto')).toBe(true);
      expect(plan.data.some((wall) => wall.flags['wiretap-markup'].opening === 'o4')).toBe(false);
      expect(draft.runs[0].openings[3].kind).toBe('unknown');
   });
});
