import { describe, it, expect } from 'vitest';
import { applyEdits, countOpenings, createDraft, OPENING_KINDS_BY_RUN } from '~/draft/model.js';

/** @type {{ width: number, height: number, gridSize: number }} The canvas bounds the tests use. */
const bounds = {
   width: 1000,
   height: 800,
   gridSize: 50,
};

/**
 * Apply ops to a fresh draft or a given one.
 * @param {object[]} ops - The edit operations.
 * @param {object} [start] - The draft to start from.
 * @returns {{ draft: object, created: string[] }} The result.
 */
function run(ops, start = createDraft()) {
   return applyEdits(start, ops, bounds);
}

/**
 * Apply ops and return the code of the refusal.
 * @param {object[]} ops - The edit operations.
 * @param {object} [start] - The draft to start from.
 * @returns {string} The refusal message.
 */
function refusal(ops, start = createDraft()) {
   try {
      applyEdits(start, ops, bounds);
   } catch (error) {
      return error.message;
   }
   return 'NO REFUSAL';
}

describe('createDraft', () => {
   it('starts empty', () => {
      expect(createDraft()).toEqual({
         runs: [],
         nextRun: 1,
         nextOpening: 1,
         source: 'trace',
      });
      expect(createDraft('draft').source).toBe('draft');
   });

   it('lists the opening kinds per run kind', () => {
      expect(OPENING_KINDS_BY_RUN.curtain).toEqual([
         'unknown',
         'gap',
      ]);
   });
});

describe('add', () => {
   it('creates r1 with rounded points and the default wall kind', () => {
      const { draft, created } = run([{
         op: 'add',
         points: [
            10.4,
            20.6,
            300,
            20,
         ],
      }]);
      expect(created).toEqual(['r1']);
      expect(draft.runs[0]).toEqual({
         id: 'r1',
         kind: 'wall',
         points: [
            10,
            21,
            300,
            20,
         ],
         openings: [],
      });
   });

   it('a failing op leaves the draft unchanged and names its index', () => {
      const start = createDraft();
      expect(() => run([
         {
            op: 'add',
            points: [
               0,
               0,
               10,
               0,
            ],
         },
         {
            op: 'delete',
            id: 'r9',
         },
      ], start)).toThrow(
         /^ID_UNKNOWN: ops\[1\]/,
      );
      expect(start.runs).toEqual([]);
   });

   it('refuses a point outside the canvas', () => {
      expect(refusal([{
         op: 'add',
         points: [
            0,
            0,
            1001,
            0,
         ],
      }])).toMatch(/^POINT_OUTSIDE: ops\[0\]/);
      expect(refusal([{
         op: 'add',
         points: [
            0,
            -1,
            10,
            0,
         ],
      }])).toMatch(/^POINT_OUTSIDE/);
   });

   it('refuses odd or short point lists and unknown kinds', () => {
      expect(refusal([{
         op: 'add',
         points: [
            0,
            0,
            10,
         ],
      }])).toMatch(/^POINTS_INVALID/);
      expect(refusal([{
         op: 'add',
         points: [
            0,
            0,
         ],
      }])).toMatch(/^POINTS_INVALID/);
      expect(refusal([{
         op: 'add',
         points: [
            0,
            0,
            5,
            5,
         ],
         kind: 'moat',
      }])).toMatch(/^KIND_INVALID/);
   });

   it('refuses an unknown op', () => {
      expect(refusal([{ op: 'frobnicate' }])).toMatch(/^OP_INVALID: ops\[0\]/);
   });
});

describe('openings', () => {
   /** @type {object} A draft with one wall from (0,0) to (400,0). */
   const base = run([{
      op: 'add',
      points: [
         0,
         0,
         400,
         0,
      ],
   }]).draft;

   it('opening adds o1 at the projected offsets and set makes it a door', () => {
      const added = run([{
         op: 'opening',
         id: 'r1',
         points: [
            100,
            0,
            140,
            0,
         ],
      }], base);
      expect(added.created).toEqual(['o1']);
      expect(added.draft.runs[0].openings).toEqual([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'unknown',
      }]);
      const set = run([{
         op: 'set',
         id: 'o1',
         kind: 'door',
      }], added.draft);
      expect(set.draft.runs[0].openings[0].kind).toBe('door');
      expect(countOpenings(set.draft)).toBe(1);
   });

   it('accepts the end points in either order', () => {
      const { draft } = run([{
         op: 'opening',
         id: 'r1',
         points: [
            140,
            0,
            100,
            0,
         ],
         kind: 'door',
      }], base);
      expect(draft.runs[0].openings[0]).toMatchObject({
         from: 100,
         to: 140,
         kind: 'door',
      });
   });

   it('keeps the openings sorted by from', () => {
      const { draft } = run(
         [
            {
               op: 'opening',
               id: 'r1',
               points: [
                  200,
                  0,
                  240,
                  0,
               ],
            },
            {
               op: 'opening',
               id: 'r1',
               points: [
                  100,
                  0,
                  140,
                  0,
               ],
            },
         ],
         base,
      );
      expect(draft.runs[0].openings.map((o) => o.id)).toEqual([
         'o2',
         'o1',
      ]);
   });

   it('a window opening takes style, spaces and inside; a door refuses style', () => {
      const { draft } = run(
         [
            {
               op: 'opening',
               id: 'r1',
               points: [
                  100,
                  0,
                  140,
                  0,
               ],
               kind: 'window',
            },
            {
               op: 'set',
               id: 'o1',
               style: 'closeup',
               spaces: 2,
               inside: [
                  120,
                  30,
               ],
            },
            {
               op: 'opening',
               id: 'r1',
               points: [
                  200,
                  0,
                  240,
                  0,
               ],
               kind: 'door',
            },
         ],
         base,
      );
      expect(draft.runs[0].openings[0]).toEqual({
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'window',
         style: 'closeup',
         spaces: 2,
         inside: [
            120,
            30,
         ],
      });
      expect(refusal([{
         op: 'set',
         id: 'o2',
         style: 'clear',
      }], draft)).toMatch(/^FIELD_INVALID: ops\[0\]/);
      expect(refusal([{
         op: 'set',
         id: 'o1',
         spaces: 21,
      }], draft)).toMatch(/^FIELD_INVALID/);
      expect(refusal([{
         op: 'set',
         id: 'o1',
         style: 'foggy',
      }], draft)).toMatch(/^FIELD_INVALID/);
   });

   it('changing a window to a door drops its window fields', () => {
      const withWindow = run(
         [
            {
               op: 'opening',
               id: 'r1',
               points: [
                  100,
                  0,
                  140,
                  0,
               ],
               kind: 'window',
            },
            {
               op: 'set',
               id: 'o1',
               style: 'clear',
            },
         ],
         base,
      ).draft;
      const { draft } = run([{
         op: 'set',
         id: 'o1',
         kind: 'door',
      }], withWindow);
      expect(draft.runs[0].openings[0]).toEqual({
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'door',
      });
   });

   it('a fence refuses a window opening and a curtain refuses a door', () => {
      const fence = run([{
         op: 'add',
         points: [
            0,
            100,
            400,
            100,
         ],
         kind: 'fence',
      }], base);
      expect(refusal([{
         op: 'opening',
         id: 'r2',
         points: [
            100,
            100,
            140,
            100,
         ],
         kind: 'window',
      }], fence.draft)).toMatch(
         /^KIND_INVALID/,
      );
      const curtain = run([{
         op: 'add',
         points: [
            0,
            200,
            400,
            200,
         ],
         kind: 'curtain',
      }], base);
      expect(refusal([{
         op: 'opening',
         id: 'r2',
         points: [
            100,
            200,
            140,
            200,
         ],
         kind: 'door',
      }], curtain.draft)).toMatch(
         /^KIND_INVALID/,
      );
   });

   it('refuses a run kind change that would disallow an existing opening', () => {
      const withDoor = run([{
         op: 'opening',
         id: 'r1',
         points: [
            100,
            0,
            140,
            0,
         ],
         kind: 'door',
      }], base).draft;
      expect(refusal([{
         op: 'set',
         id: 'r1',
         kind: 'curtain',
      }], withDoor)).toMatch(/^KIND_INVALID/);
      expect(run([{
         op: 'set',
         id: 'r1',
         kind: 'fence',
      }], withDoor).draft.runs[0].kind).toBe('fence');
   });

   it('overlapping openings are refused and touching ones are allowed', () => {
      const first = run([{
         op: 'opening',
         id: 'r1',
         points: [
            100,
            0,
            140,
            0,
         ],
      }], base).draft;
      expect(refusal([{
         op: 'opening',
         id: 'r1',
         points: [
            130,
            0,
            170,
            0,
         ],
      }], first)).toMatch(/^OPENING_OVERLAP/);
      const touching = run([{
         op: 'opening',
         id: 'r1',
         points: [
            140,
            0,
            170,
            0,
         ],
      }], first);
      expect(touching.draft.runs[0].openings).toHaveLength(2);
   });

   it('refuses an opening whose end is far from the run', () => {
      expect(refusal([{
         op: 'opening',
         id: 'r1',
         points: [
            100,
            60,
            140,
            0,
         ],
      }], base)).toMatch(/^OPENING_OFF_RUN/);
      expect(run([{
         op: 'opening',
         id: 'r1',
         points: [
            100,
            25,
            140,
            0,
         ],
      }], base).created).toEqual(['o1']);
   });

   it('refuses an opening shorter than one pixel', () => {
      expect(refusal([{
         op: 'opening',
         id: 'r1',
         points: [
            100,
            0,
            100,
            0,
         ],
      }], base)).toMatch(/^POINTS_INVALID/);
   });
});

describe('split and join', () => {
   /** @type {object} A bent wall with a door on the first leg and another on the second. */
   const bent = run([
      {
         op: 'add',
         points: [
            0,
            0,
            400,
            0,
            400,
            300,
         ],
      },
      {
         op: 'opening',
         id: 'r1',
         points: [
            50,
            0,
            90,
            0,
         ],
         kind: 'door',
      },
      {
         op: 'opening',
         id: 'r1',
         points: [
            400,
            100,
            400,
            150,
         ],
         kind: 'door',
      },
   ]).draft;

   it('split moves later openings to the new run with reduced offsets', () => {
      const { draft, created } = run([{
         op: 'split',
         id: 'r1',
         at: 1,
      }], bent);
      expect(created).toEqual(['r2']);
      expect(draft.runs[0]).toMatchObject({
         id: 'r1',
         points: [
            0,
            0,
            400,
            0,
         ],
      });
      expect(draft.runs[0].openings.map((o) => o.id)).toEqual(['o1']);
      expect(draft.runs[1]).toMatchObject({
         id: 'r2',
         kind: 'wall',
         points: [
            400,
            0,
            400,
            300,
         ],
      });
      expect(draft.runs[1].openings).toEqual([{
         id: 'o2',
         from: 100,
         to: 150,
         kind: 'door',
      }]);
   });

   it('split through an opening is refused', () => {
      const through = run([{
         op: 'opening',
         id: 'r1',
         points: [
            380,
            0,
            400,
            20,
         ],
         kind: 'door',
      }], bent).draft;
      expect(refusal([{
         op: 'split',
         id: 'r1',
         at: 1,
      }], through)).toMatch(/^SPLIT_THROUGH_OPENING/);
   });

   it('split refuses an index at an end', () => {
      expect(refusal([{
         op: 'split',
         id: 'r1',
         at: 0,
      }], bent)).toMatch(/^INDEX_INVALID/);
      expect(refusal([{
         op: 'split',
         id: 'r1',
         at: 2,
      }], bent)).toMatch(/^INDEX_INVALID/);
   });

   it('join reverses a run when needed and keeps opening scene positions', () => {
      const start = run([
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
            op: 'opening',
            id: 'r1',
            points: [
               20,
               0,
               40,
               0,
            ],
            kind: 'door',
         },
         {
            op: 'add',
            points: [
               300,
               0,
               100,
               0,
            ],
         },
         {
            op: 'opening',
            id: 'r2',
            points: [
               250,
               0,
               200,
               0,
            ],
            kind: 'door',
         },
      ]).draft;
      const { draft } = run([{
         op: 'join',
         id: 'r1',
         with: 'r2',
      }], start);
      expect(draft.runs).toHaveLength(1);
      expect(draft.runs[0].points).toEqual([
         0,
         0,
         100,
         0,
         300,
         0,
      ]);
      expect(draft.runs[0].openings).toEqual([
         {
            id: 'o1',
            from: 20,
            to: 40,
            kind: 'door',
         },
         {
            id: 'o2',
            from: 200,
            to: 250,
            kind: 'door',
         },
      ]);
   });

   it('join adds a connecting segment across a gap and shifts the later openings', () => {
      const start = run([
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
            op: 'add',
            points: [
               130,
               0,
               300,
               0,
            ],
         },
         {
            op: 'opening',
            id: 'r2',
            points: [
               150,
               0,
               170,
               0,
            ],
            kind: 'door',
         },
      ]).draft;
      const { draft } = run([{
         op: 'join',
         id: 'r1',
         with: 'r2',
      }], start);
      expect(draft.runs[0].points).toEqual([
         0,
         0,
         100,
         0,
         130,
         0,
         300,
         0,
      ]);
      expect(draft.runs[0].openings).toEqual([{
         id: 'o1',
         from: 150,
         to: 170,
         kind: 'door',
      }]);
   });

   it('join of the start of the first with the end of the second keeps the second first', () => {
      const start = run([
         {
            op: 'add',
            points: [
               200,
               0,
               300,
               0,
            ],
         },
         {
            op: 'add',
            points: [
               0,
               0,
               200,
               0,
            ],
         },
      ]).draft;
      const { draft } = run([{
         op: 'join',
         id: 'r1',
         with: 'r2',
      }], start);
      expect(draft.runs[0].points).toEqual([
         0,
         0,
         200,
         0,
         300,
         0,
      ]);
   });

   it('join refuses runs of different kinds and unknown ids', () => {
      const start = run([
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
            op: 'add',
            points: [
               100,
               0,
               200,
               0,
            ],
            kind: 'fence',
         },
      ]).draft;
      expect(refusal([{
         op: 'join',
         id: 'r1',
         with: 'r2',
      }], start)).toMatch(/^KIND_MISMATCH/);
      expect(refusal([{
         op: 'join',
         id: 'r1',
         with: 'r9',
      }], start)).toMatch(/^ID_UNKNOWN/);
      expect(refusal([{
         op: 'join',
         id: 'r1',
         with: 'r1',
      }], start)).toMatch(/^ID_UNKNOWN/);
   });
});

describe('move, insert and delete', () => {
   /** @type {object} A straight wall with a door at 100 to 140. */
   const straight = run([
      {
         op: 'add',
         points: [
            0,
            0,
            400,
            0,
         ],
      },
      {
         op: 'opening',
         id: 'r1',
         points: [
            100,
            0,
            140,
            0,
         ],
         kind: 'door',
      },
   ]).draft;

   it('move that drags an opening more than half a space away is refused', () => {
      expect(refusal([{
         op: 'move',
         id: 'r1',
         at: 1,
         points: [
            400,
            400,
         ],
      }], straight)).toMatch(/^OPENING_DISPLACED/);
   });

   it('move that keeps the openings close re-projects them', () => {
      const { draft } = run([{
         op: 'move',
         id: 'r1',
         at: 1,
         points: [
            400,
            10,
         ],
      }], straight);
      expect(draft.runs[0].points).toEqual([
         0,
         0,
         400,
         10,
      ]);
      expect(draft.runs[0].openings[0].from).toBeCloseTo(100, 0);
   });

   it('move refuses bad indices, outside points and bad ids', () => {
      expect(refusal([{
         op: 'move',
         id: 'r1',
         at: 2,
         points: [
            1,
            1,
         ],
      }], straight)).toMatch(/^INDEX_INVALID/);
      expect(refusal([{
         op: 'move',
         id: 'r1',
         at: 0,
         points: [
            -1,
            1,
         ],
      }], straight)).toMatch(/^POINT_OUTSIDE/);
      expect(refusal([{
         op: 'move',
         id: 'o1',
         at: 0,
         points: [
            1,
            1,
         ],
      }], straight)).toMatch(/^ID_UNKNOWN/);
   });

   it('insert makes the point index at and keeps the openings', () => {
      const { draft } = run([{
         op: 'insert',
         id: 'r1',
         at: 1,
         points: [
            200,
            5,
         ],
      }], straight);
      expect(draft.runs[0].points).toEqual([
         0,
         0,
         200,
         5,
         400,
         0,
      ]);
      expect(draft.runs[0].openings).toHaveLength(1);
      expect(run([{
         op: 'insert',
         id: 'r1',
         at: 2,
         points: [
            500,
            5,
         ],
      }], straight).draft.runs[0].points).toEqual([
         0,
         0,
         400,
         0,
         500,
         5,
      ]);
      expect(refusal([{
         op: 'insert',
         id: 'r1',
         at: 3,
         points: [
            1,
            1,
         ],
      }], straight)).toMatch(/^INDEX_INVALID/);
   });

   it('delete of an opening closes the wall; delete of a run removes its openings', () => {
      const closed = run([{
         op: 'delete',
         id: 'o1',
      }], straight).draft;
      expect(closed.runs[0].openings).toEqual([]);
      const gone = run([{
         op: 'delete',
         id: 'r1',
      }], straight).draft;
      expect(gone.runs).toEqual([]);
      expect(countOpenings(gone)).toBe(0);
   });

   it('ids are never reused after a delete', () => {
      const { draft, created } = run(
         [
            {
               op: 'delete',
               id: 'r1',
            },
            {
               op: 'add',
               points: [
                  0,
                  0,
                  10,
                  0,
               ],
            },
            {
               op: 'opening',
               id: 'r2',
               points: [
                  2,
                  0,
                  6,
                  0,
               ],
            },
         ],
         straight,
      );
      expect(created).toEqual([
         'r2',
         'o2',
      ]);
      expect(draft.runs[0].id).toBe('r2');
   });
});

describe('split rounding', () => {
   it('cuts at the rounded cut offset so an opening that starts there moves whole', () => {
      /** @type {object} A bend whose first leg is 14.142 px long and a door that starts at 14.1 px. */
      const start = run([
         {
            op: 'add',
            points: [
               0,
               0,
               10,
               10,
               20,
               10,
            ],
         },
         {
            op: 'opening',
            id: 'r1',
            points: [
               10,
               10,
               20,
               10,
            ],
            kind: 'door',
         },
      ]).draft;
      expect(start.runs[0].openings[0]).toMatchObject({
         from: 14.1,
         to: 24.1,
      });
      const { draft } = run([{
         op: 'split',
         id: 'r1',
         at: 1,
      }], start);
      expect(draft.runs[0].openings).toEqual([]);
      expect(draft.runs[1].openings).toEqual([{
         id: 'o1',
         from: 0,
         to: 10,
         kind: 'door',
      }]);
   });
});

describe('re-projected openings', () => {
   /** @type {{ width: number, height: number, gridSize: number }} Bounds whose half space lets the folds through. */
   const wide = {
      width: 1000,
      height: 800,
      gridSize: 100,
   };

   it('a move or insert that makes two openings overlap is refused', () => {
      /** @type {object} A straight run with two doors that nearly touch. */
      const start = applyEdits(
         createDraft(),
         [
            {
               op: 'add',
               points: [
                  0,
                  0,
                  60,
                  0,
                  120,
                  0,
                  180,
                  0,
               ],
            },
            {
               op: 'opening',
               id: 'r1',
               points: [
                  24,
                  0,
                  43,
                  0,
               ],
               kind: 'door',
            },
            {
               op: 'opening',
               id: 'r1',
               points: [
                  51,
                  0,
                  74,
                  0,
               ],
               kind: 'door',
            },
         ],
         wide,
      ).draft;
      /** @type {object[]} An insert that bends the run, then a move that folds it back over the doors. */
      const ops = [
         {
            op: 'insert',
            id: 'r1',
            at: 1,
            points: [
               56,
               40,
            ],
         },
         {
            op: 'move',
            id: 'r1',
            at: 2,
            points: [
               180,
               20,
            ],
         },
      ];
      expect(() => applyEdits(start, ops, wide)).toThrow(/^OPENING_OVERLAP: ops\[1\] /);
      expect(start.runs[0].openings.map((o) => [o.from, o.to])).toEqual([
         [
            24,
            43,
         ],
         [
            51,
            74,
         ],
      ]);
   });
});

describe('unknown op fields', () => {
   it('refuses a field the op does not know, naming it', () => {
      expect(refusal([{
         op: 'add',
         points: [
            10,
            10,
            300,
            10,
         ],
         kinds: 'fence',
      }])).toBe('FIELD_INVALID: ops[0] unknown field kinds');
   });
});
