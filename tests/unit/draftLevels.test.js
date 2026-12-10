import { describe, it, expect } from 'vitest';
import { applyEdits, createDraft } from '~/draft/model.js';

/**
 * @type {{ width: number, height: number, gridSize: number, levelId: string, levelIds: string[] }} The canvas and
 * level bounds: the draft's home level is L1 of a scene with levels L1, L2 and L3.
 */
const BOUNDS = {
   width: 2000,
   height: 1600,
   gridSize: 50,
   levelId: 'L1',
   levelIds: [
      'L1',
      'L2',
      'L3',
   ],
};

/** @type {number[]} The triangle the link tests start from. */
const TRIANGLE = [
   100,
   100,
   200,
   100,
   200,
   200,
];

/**
 * Apply ops to a fresh draft or a given one.
 * @param {object[]} ops - The edit operations.
 * @param {object} [start] - The draft to start from.
 * @returns {{ draft: object, created: string[] }} The edited draft and the ids the ops created.
 * @throws {Error} The refusal of the first failing op.
 */
function edit(ops, start = createDraft()) {
   return applyEdits(start, ops, BOUNDS);
}

/**
 * Apply ops and return the message of the refusal.
 * @param {object[]} ops - The edit operations.
 * @param {object} [start] - The draft to start from.
 * @returns {string} The refusal message, or 'NO REFUSAL' when every op applied.
 */
function refusal(ops, start = createDraft()) {
   try {
      applyEdits(start, ops, BOUNDS);
   } catch (error) {
      return error.message;
   }
   return 'NO REFUSAL';
}

/**
 * Build a draft holding link k1, the triangle linking L1 and L2.
 * @returns {object} A draft whose only content is that stairs link.
 * @throws {Error} When the link op is refused.
 */
function linkDraft() {
   return edit([{
      op: 'link',
      points: [...TRIANGLE],
      levels: [
         'L1',
         'L2',
      ],
   }]).draft;
}

/**
 * Build a draft holding run r1, a wall from (0, 0) to (100, 0) on the home level only.
 * @returns {object} A draft whose only content is that wall.
 * @throws {Error} When the add op is refused.
 */
function runDraft() {
   return edit([{
      op: 'add',
      points: [
         0,
         0,
         100,
         0,
      ],
   }]).draft;
}

describe('link', () => {
   it('link adds k1 with its points and levels, kind stairs by default', () => {
      const { draft, created } = edit([{
         op: 'link',
         points: [...TRIANGLE],
         levels: [
            'L1',
            'L2',
         ],
      }]);
      expect(created).toEqual(['k1']);
      expect(draft.links).toEqual([{
         id: 'k1',
         points: [...TRIANGLE],
         levels: [
            'L1',
            'L2',
         ],
         kind: 'stairs',
      }]);
      expect(draft.nextLink).toBe(2);
   });

   it('link takes kind ladder and refuses another kind with KIND_INVALID', () => {
      const { draft } = edit([{
         op: 'link',
         points: [...TRIANGLE],
         levels: [
            'L1',
            'L2',
         ],
         kind: 'ladder',
      }]);
      expect(draft.links[0].kind).toBe('ladder');
      expect(refusal([{
         op: 'link',
         points: [...TRIANGLE],
         levels: [
            'L1',
            'L2',
         ],
         kind: 'door',
      }])).toMatch(/^KIND_INVALID: ops\[0\] /);
   });

   it('link needs an even count of at least 6 numbers inside the canvas', () => {
      /** @type {{ points: number[], code: RegExp }[]} Each refused point list and its refusal. */
      const cases = [
         {
            points: [
               100,
               100,
               200,
               100,
            ],
            code: /^POINTS_INVALID: ops\[0\] /,
         },
         {
            points: [
               100,
               100,
               200,
               100,
               200,
            ],
            code: /^POINTS_INVALID: ops\[0\] /,
         },
         {
            points: [
               100,
               100,
               200,
               100,
               200,
               1700,
            ],
            code: /^POINT_OUTSIDE: ops\[0\] /,
         },
      ];
      for (const { points, code } of cases) {
         expect(refusal([{
            op: 'link',
            points,
            levels: [
               'L1',
               'L2',
            ],
         }])).toMatch(code);
      }
   });

   it('link levels must be a list of distinct, non-empty strings: LEVELS_INVALID', () => {
      /** @type {object[]} Link ops whose levels are missing or malformed. */
      const ops = [
         {
            op: 'link',
            points: [...TRIANGLE],
         },
         {
            op: 'link',
            points: [...TRIANGLE],
            levels: 'L1',
         },
         {
            op: 'link',
            points: [...TRIANGLE],
            levels: [
               'L1',
               'L1',
            ],
         },
         {
            op: 'link',
            points: [...TRIANGLE],
            levels: [
               'L1',
               '',
            ],
         },
      ];
      for (const op of ops) {
         expect(refusal([op])).toMatch(/^LEVELS_INVALID: ops\[0\] /);
      }
   });

   it('a link may hold one level or a level the scene lacks; map_check reports those', () => {
      /** @type {string[][]} Level lists map_check judges, not map_edit. */
      const lists = [
         ['L1'],
         [
            'L1',
            'LX',
         ],
      ];
      for (const levels of lists) {
         const { draft } = edit([{
            op: 'link',
            points: [...TRIANGLE],
            levels,
         }]);
         expect(draft.links[0].levels).toEqual(levels);
      }
   });

   it('delete, move, insert and set change a link', () => {
      /** @type {object} The draft after each op. */
      let draft = linkDraft();
      draft = edit([{
         op: 'move',
         id: 'k1',
         at: 1,
         points: [
            250,
            100,
         ],
      }], draft).draft;
      expect(draft.links[0].points).toEqual([
         100,
         100,
         250,
         100,
         200,
         200,
      ]);
      draft = edit([{
         op: 'insert',
         id: 'k1',
         at: 3,
         points: [
            100,
            200,
         ],
      }], draft).draft;
      expect(draft.links[0].points).toHaveLength(8);
      expect(draft.links[0].points.slice(6)).toEqual([
         100,
         200,
      ]);
      draft = edit([{
         op: 'set',
         id: 'k1',
         kind: 'ladder',
         levels: [
            'L1',
            'L3',
         ],
      }], draft).draft;
      expect(draft.links[0].kind).toBe('ladder');
      expect(draft.links[0].levels).toEqual([
         'L1',
         'L3',
      ]);
      draft = edit([{
         op: 'delete',
         id: 'k1',
      }], draft).draft;
      expect(draft.links).toEqual([]);
   });

   it('move and insert on a link refuse an index outside its points with INDEX_INVALID', () => {
      const start = linkDraft();
      expect(refusal([{
         op: 'move',
         id: 'k1',
         at: 3,
         points: [
            150,
            150,
         ],
      }], start)).toMatch(/^INDEX_INVALID: ops\[0\] /);
      expect(refusal([{
         op: 'insert',
         id: 'k1',
         at: 4,
         points: [
            150,
            150,
         ],
      }], start)).toMatch(/^INDEX_INVALID: ops\[0\] /);
   });

   it('set on a link refuses style, spaces and inside, and needs kind or levels: FIELD_INVALID', () => {
      const start = linkDraft();
      /** @type {object[]} Set ops a link does not take. */
      const ops = [
         {
            op: 'set',
            id: 'k1',
            style: 'clear',
         },
         {
            op: 'set',
            id: 'k1',
            spaces: 1,
         },
         {
            op: 'set',
            id: 'k1',
            inside: [
               150,
               150,
            ],
         },
         {
            op: 'set',
            id: 'k1',
         },
      ];
      for (const op of ops) {
         expect(refusal([op], start)).toMatch(/^FIELD_INVALID: ops\[0\] /);
      }
   });

   it('split, join and opening refuse a link id with ID_UNKNOWN', () => {
      const start = edit([{
         op: 'add',
         points: [
            0,
            0,
            100,
            0,
         ],
      }], linkDraft()).draft;
      /** @type {object[]} Run-only ops naming the link. */
      const ops = [
         {
            op: 'split',
            id: 'k1',
            at: 1,
         },
         {
            op: 'join',
            id: 'r1',
            with: 'k1',
         },
         {
            op: 'opening',
            id: 'k1',
            points: [
               120,
               100,
               160,
               100,
            ],
         },
      ];
      for (const op of ops) {
         expect(refusal([op], start)).toMatch(/^ID_UNKNOWN: ops\[0\] /);
      }
   });
});

describe('run levels', () => {
   it('set levels on a run stores the list, all, or nothing for the home level alone', () => {
      /** @type {object} The draft after each op. */
      let draft = edit([{
         op: 'set',
         id: 'r1',
         levels: [
            'L1',
            'L2',
         ],
      }], runDraft()).draft;
      expect(draft.runs[0].levels).toEqual([
         'L1',
         'L2',
      ]);
      draft = edit([{
         op: 'set',
         id: 'r1',
         levels: ['all'],
      }], draft).draft;
      expect(draft.runs[0].levels).toBe('all');
      draft = edit([{
         op: 'set',
         id: 'r1',
         levels: ['L1'],
      }], draft).draft;
      expect('levels' in draft.runs[0]).toBe(false);
   });

   it('set levels refuses a list without the home level, a level the scene lacks, or all with another id', () => {
      const start = runDraft();
      /** @type {string[][]} Level lists a run cannot hold. */
      const lists = [
         ['L2'],
         [
            'L1',
            'LX',
         ],
         [
            'all',
            'L2',
         ],
         [],
      ];
      for (const levels of lists) {
         expect(refusal([{
            op: 'set',
            id: 'r1',
            levels,
         }], start)).toMatch(/^LEVELS_INVALID: ops\[0\] /);
      }
   });

   it('set on a run takes kind or levels, and refuses an op with neither: FIELD_INVALID', () => {
      const start = runDraft();
      const { draft } = edit([{
         op: 'set',
         id: 'r1',
         levels: [
            'L1',
            'L3',
         ],
      }], start);
      expect(draft.runs[0]).toMatchObject({
         kind: 'wall',
         levels: [
            'L1',
            'L3',
         ],
      });
      expect(edit([{
         op: 'set',
         id: 'r1',
         kind: 'fence',
      }], start).draft.runs[0].kind).toBe('fence');
      expect(refusal([{
         op: 'set',
         id: 'r1',
      }], start)).toMatch(/^FIELD_INVALID: ops\[0\] /);
   });

   it('add takes levels with the rules of set', () => {
      const { draft } = edit([{
         op: 'add',
         points: [
            0,
            0,
            100,
            0,
         ],
         levels: ['all'],
      }]);
      expect(draft.runs[0].levels).toBe('all');
      expect(refusal([{
         op: 'add',
         points: [
            0,
            0,
            100,
            0,
         ],
         levels: ['L2'],
      }])).toMatch(/^LEVELS_INVALID: ops\[0\] /);
   });

   it('split keeps the levels on both halves; join keeps the levels of the run named by id', () => {
      const split = edit([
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
            levels: [
               'L1',
               'L2',
            ],
         },
         {
            op: 'split',
            id: 'r1',
            at: 1,
         },
      ]).draft;
      expect(split.runs.map((run) => run.levels)).toEqual([
         [
            'L1',
            'L2',
         ],
         [
            'L1',
            'L2',
         ],
      ]);
      const pair = edit([
         {
            op: 'add',
            points: [
               0,
               0,
               100,
               0,
            ],
            levels: ['all'],
         },
         {
            op: 'add',
            points: [
               100,
               0,
               200,
               0,
            ],
            levels: [
               'L1',
               'L3',
            ],
         },
      ]).draft;
      /** @type {object[]} The run left by joining r2 onto r1. */
      const ontoFirst = edit([{
         op: 'join',
         id: 'r1',
         with: 'r2',
      }], pair).draft.runs;
      expect(ontoFirst).toHaveLength(1);
      expect(ontoFirst[0].levels).toBe('all');
      /** @type {object[]} The run left by joining r1 onto r2. */
      const ontoSecond = edit([{
         op: 'join',
         id: 'r2',
         with: 'r1',
      }], pair).draft.runs;
      expect(ontoSecond).toHaveLength(1);
      expect(ontoSecond[0].levels).toEqual([
         'L1',
         'L3',
      ]);
   });
});
