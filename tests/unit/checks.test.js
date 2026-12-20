import { describe, it, expect } from 'vitest';
import { ISSUE_ROWS_MAX, runChecks } from '~/check/checks.js';

/** @type {import('~/scene/target.js').MapTarget} The target: a 1000 by 1000 rectangle, 50 px spaces. */
const target = {
   rect: {
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
   },
   gridSize: 50,
};

/** @type {import('~/check/levelChecks.js').LevelContext} A check of level L1 in a scene of levels L1 and L2, alone. */
const context = {
   levelId: 'L1',
   levelIds: [
      'L1',
      'L2',
   ],
   others: [],
   walls: () => [],
   tolerance: 25,
};

/**
 * Build a draft from runs.
 * @param {import('~/draft/model.js').Run[]} runs - The runs, in id order, that the draft holds.
 * @returns {import('~/draft/model.js').Draft} The draft with those runs and fresh id counters.
 */
function draftOf(runs) {
   return {
      runs,
      links: [],
      nextRun: runs.length + 1,
      nextOpening: 10,
      nextLink: 1,
   };
}

/**
 * Build a wall run.
 * @param {string} id - The run id.
 * @param {number[]} points - The flat [x0, y0, x1, y1, ...] vertices in scene px.
 * @param {import('~/draft/model.js').Opening[]} [openings] - The doors and windows on the wall, none by default.
 * @returns {import('~/draft/model.js').Run} The run.
 */
function wall(id, points, openings = []) {
   return {
      id,
      kind: 'wall',
      points,
      openings,
   };
}

/**
 * Build a square room from 200 to 400 made of four welded runs.
 * @param {{ door?: boolean, window?: boolean, gap?: number }} [options] - A door "o1" in the top run, a window "o2"
 * in the right run, and how many px the right run's top end sits below the corner.
 * @returns {import('~/draft/model.js').Draft} The draft.
 */
function room(options = {}) {
   /** @type {number} The right run's top y. */
   const top = 200 + (options.gap ?? 0);
   return draftOf([
      wall('r1', [
         200,
         200,
         400,
         200,
      ], options.door ? [{
         id: 'o1',
         from: 75,
         to: 125,
         kind: 'door',
      }] : []),
      wall('r2', [
         400,
         top,
         400,
         400,
      ], options.window ? [{
         id: 'o2',
         from: 75,
         to: 125,
         kind: 'window',
      }] : []),
      wall('r3', [
         400,
         400,
         200,
         400,
      ]),
      wall('r4', [
         200,
         400,
         200,
         200,
      ]),
   ]);
}

/** @type {import('~/scene/target.js').MapTarget} The target: a 1000 by 1000 rectangle, 100 px spaces (25 px cells). */
const target100 = {
   rect: {
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
   },
   gridSize: 100,
};

/**
 * Build the three runs of a room from 200 to 600 other than its left wall: top, right and bottom.
 * @returns {import('~/draft/model.js').Run[]} The runs r2, r3 and r4.
 */
function roomSides() {
   return [
      wall('r2', [
         200,
         200,
         600,
         200,
      ]),
      wall('r3', [
         600,
         200,
         600,
         600,
      ]),
      wall('r4', [
         600,
         600,
         200,
         600,
      ]),
   ];
}

/**
 * Build the room from 200 to 600 whose left wall runs on past its top corner and turns back into a stub. The stub
 * ends inside the room along y 400 with a gap from offset 940 to 1060, whose middle, offset 1000, is the point 200,400
 * where the left wall passes at offset 200, far outside the gap's reach of arc length.
 * @returns {import('~/draft/model.js').Draft} The draft.
 */
function hairpinRoom() {
   return draftOf([
      wall('r1', [
         200,
         600,
         200,
         200,
         200,
         100,
         100,
         100,
         100,
         400,
         300,
         400,
      ], [{
         id: 'o1',
         from: 940,
         to: 1060,
         kind: 'gap',
      }]),
      ...roomSides(),
   ]);
}

/**
 * Build the room from 200 to 600 with a plain left wall and a run r5 that crosses its right wall and leaves the scene
 * rectangle, optionally with a gap whose middle, x 1150, lies off the rectangle.
 * @param {boolean} withGap - Whether r5 holds the gap "o5" from offset 640 to 660.
 * @returns {import('~/draft/model.js').Draft} The draft.
 */
function offRectRoom(withGap) {
   return draftOf([
      wall('r1', [
         200,
         600,
         200,
         200,
      ]),
      ...roomSides(),
      wall('r5', [
         500,
         500,
         1200,
         500,
      ], withGap ? [{
         id: 'o5',
         from: 640,
         to: 660,
         kind: 'gap',
      }] : []),
   ]);
}

describe('runChecks', () => {
   it('a closed room with a door has no loose end, no sealed room and no leak', () => {
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(room({ door: true }), target, context);
      expect(report.issues).toEqual([]);
      expect(report.counts).toEqual({
         unknown: 0,
         loose: 0,
         unhosted: 0,
         sealed: 0,
         leak: 0,
         inside: 0,
         'link-levels': 0,
         'link-wall': 0,
         shared: 0,
      });
      expect(report.more).toBe(false);
   });

   it('a corner left 30 px open gives two loose ends and a leak at the door', () => {
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(room({
         door: true,
         gap: 30,
      }), target, context);
      expect(report.issues).toEqual([
         [
            'loose',
            'r1',
            400,
            200,
         ],
         [
            'loose',
            'r2',
            400,
            230,
         ],
         [
            'leak',
            'o1',
         ],
      ]);
   });

   it('a closed box with no door inside a room is sealed', () => {
      /** @type {import('~/draft/model.js').Draft} A room with a door and a solid box inside it. */
      const draft = room({ door: true });
      draft.runs.push(wall('r5', [
         250,
         250,
         350,
         250,
         350,
         350,
         250,
         350,
         250,
         250,
      ]));
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.counts.sealed).toBe(1);
      /** @type {(string | number)[]} The sealed row. */
      const row = report.issues.find((issue) => issue[0] === 'sealed');
      expect(row[1]).toBeGreaterThan(250);
      expect(row[1]).toBeLessThan(350);
      expect(row[2]).toBeGreaterThan(250);
      expect(row[2]).toBeLessThan(350);
      // The box interior is about 100 by 100 px, four spaces squared, less the cells its outline covers.
      expect(row[3]).toBeGreaterThan(2);
      expect(row[3]).toBeLessThanOrEqual(4);
   });

   it('a door at a free run end is unhosted', () => {
      /** @type {import('~/draft/model.js').Draft} One run with a door at its start. */
      const draft = draftOf([wall('r1', [
         200,
         500,
         400,
         500,
      ], [{
         id: 'o1',
         from: 0,
         to: 50,
         kind: 'door',
      }])]);
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.issues).toContainEqual([
         'unhosted',
         'o1',
      ]);
      expect(report.counts.unhosted).toBe(1);
      expect(report.counts.loose).toBe(2);
   });

   it('an unknown opening is listed first', () => {
      /** @type {import('~/draft/model.js').Draft} A room whose door is not classified. */
      const draft = room({ door: true });
      draft.runs[0].openings[0].kind = 'unknown';
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.issues[0]).toEqual([
         'unknown',
         'o1',
      ]);
      expect(report.counts.unknown).toBe(1);
   });

   it('a window on the room wall gets the inside point in the room', () => {
      /** @type {import('~/draft/model.js').Draft} A room with a door and a window. */
      const draft = room({
         door: true,
         window: true,
      });
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.insideSet).toBe(1);
      expect(report.issues).toHaveLength(1);
      expect(report.issues[0][0]).toBe('inside');
      expect(report.issues[0][1]).toBe('o2');
      expect(report.issues[0][2]).toBeGreaterThan(200);
      expect(report.issues[0][2]).toBeLessThan(400);
      expect(report.issues[0][3]).toBeGreaterThan(200);
      expect(report.issues[0][3]).toBeLessThan(400);
      expect(draft.runs[1].openings[0].inside).toEqual([
         report.issues[0][2],
         report.issues[0][3],
      ]);
   });

   it('keeps an inside point the agent gave', () => {
      /** @type {import('~/draft/model.js').Draft} A room whose window already has an inside point. */
      const draft = room({
         door: true,
         window: true,
      });
      draft.runs[1].openings[0].inside = [
         380,
         300,
      ];
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.insideSet).toBe(0);
      expect(draft.runs[1].openings[0].inside).toEqual([
         380,
         300,
      ]);
   });

   it('a closed room with solid walls and no door is sealed', () => {
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(room(), target, context);
      expect(report.counts.sealed).toBe(1);
   });

   it('a curtain side does not block, so the room is not sealed', () => {
      /** @type {import('~/draft/model.js').Draft} A closed room whose right wall is a curtain. */
      const draft = room();
      draft.runs[1].kind = 'curtain';
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.counts.sealed).toBe(0);
   });

   it('a gap in a wall leaves the room open, so it is not sealed', () => {
      /** @type {import('~/draft/model.js').Draft} A closed room whose top wall holds a gap. */
      const draft = room();
      draft.runs[0].openings.push({
         id: 'o1',
         from: 75,
         to: 125,
         kind: 'gap',
      });
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.counts.sealed).toBe(0);
   });

   it('rows stop at 40 and more is true', () => {
      /** @type {import('~/draft/model.js').Run[]} Fifty separate runs, each with two loose ends. */
      const runs = [];
      for (let i = 0; i < 50; i += 1) {
         runs.push(wall('r' + (i + 1), [
            100,
            20 + i * 19,
            200,
            20 + i * 19,
         ]));
      }
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draftOf(runs), target, context);
      expect(report.issues).toHaveLength(ISSUE_ROWS_MAX);
      expect(report.counts.loose).toBe(100);
      expect(report.more).toBe(true);
   });

   it('a run that closes on its own middle is not loose at the closing end', () => {
      /** @type {import('~/check/checks.js').CheckReport} The report for a run that ends on its first stretch. */
      const report = runChecks(draftOf([wall('r1', [
         200,
         200,
         400,
         200,
         400,
         400,
         300,
         400,
         300,
         200,
      ])]), target, context);
      expect(report.issues.filter((issue) => issue[0] === 'loose')).toEqual([[
         'loose',
         'r1',
         200,
         200,
      ]]);
   });

   it('a door narrower than two raster cells still opens a room in the sealed pass', () => {
      /** @type {import('~/draft/model.js').Draft} A closed room whose door is 10 px wide, under one 12 px cell. */
      const draft = room();
      draft.runs[0].openings.push({
         id: 'o1',
         from: 95,
         to: 105,
         kind: 'door',
      });
      expect(runChecks(draft, target, context).counts.sealed).toBe(0);
   });

   it('a door narrower than two raster cells reports a leak when the room is open elsewhere', () => {
      /** @type {import('~/draft/model.js').Draft} A room with a 30 px corner gap and a 10 px door. */
      const draft = room({ gap: 30 });
      draft.runs[0].openings.push({
         id: 'o1',
         from: 95,
         to: 105,
         kind: 'door',
      });
      expect(runChecks(draft, target, context).issues).toContainEqual([
         'leak',
         'o1',
      ]);
   });

   it('a door at the seam of a loop whose ends nearly meet still opens the room', () => {
      /** @type {import('~/draft/model.js').Draft} One run around a square from 305 back to 300 on the top side. */
      const draft = draftOf([wall('r1', [
         305,
         200,
         400,
         200,
         400,
         400,
         200,
         400,
         200,
         200,
         300,
         200,
      ], [{
         id: 'o1',
         from: 0,
         to: 4,
         kind: 'door',
      }])]);
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, context);
      expect(report.counts.loose).toBe(0);
      expect(report.counts.sealed).toBe(0);
   });

   it('does not call a run end loose when it sits at the scene edge', () => {
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draftOf([wall('r1', [
         0,
         500,
         1000,
         500,
      ])]), target, context);
      expect(report.counts.loose).toBe(0);
   });

   it('puts link and shared rows after the other rows, in the order link-levels, link-wall, shared', () => {
      /** @type {import('~/draft/model.js').Draft} A lone run with two loose ends and a one-level link it crosses. */
      const draft = draftOf([wall('r1', [
         150,
         50,
         150,
         250,
      ])]);
      draft.links.push({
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
         levels: ['L1'],
         kind: 'stairs',
      });
      /** @type {import('~/check/levelChecks.js').LevelContext} The context with an L2 draft holding the same run. */
      const withOther = {
         ...context,
         others: [{
            levelId: 'L2',
            draft: draftOf([wall('r7', [
               150,
               50,
               150,
               250,
            ])]),
         }],
      };
      /** @type {import('~/check/checks.js').CheckReport} The issue rows, per-kind counts and inside total. */
      const report = runChecks(draft, target, withOther);
      expect(report.issues.map((issue) => issue[0])).toEqual([
         'loose',
         'loose',
         'link-levels',
         'link-wall',
         'shared',
      ]);
   });

   it('keeps the 40-row cap and counts every row of the new kinds', () => {
      /** @type {import('~/draft/model.js').Run[]} Forty-five runs on L2, each the same as the checked run. */
      const copies = [];
      for (let i = 0; i < 45; i += 1) {
         copies.push(wall('r' + (i + 1), [
            0,
            500,
            1000,
            500,
         ]));
      }
      /** @type {import('~/check/levelChecks.js').LevelContext} The context with the L2 draft of the copies. */
      const withOther = {
         ...context,
         others: [{
            levelId: 'L2',
            draft: draftOf(copies),
         }],
      };
      /** @type {import('~/check/checks.js').CheckReport} The report of one edge-to-edge run with no loose end. */
      const report = runChecks(draftOf([wall('r1', [
         0,
         500,
         1000,
         500,
      ])]), target, withOther);
      expect(report.issues).toHaveLength(ISSUE_ROWS_MAX);
      expect(report.counts.shared).toBe(45);
      expect(report.more).toBe(true);
   });

   it('a far part of the same run still blocks the middle cell of its left-open opening', () => {
      expect(runChecks(hairpinRoom(), target100, context).counts.sealed).toBe(1);
   });

   it('a narrow gap next to the seam of a closed run still opens the room', () => {
      const seamLoop = draftOf([wall('r1', [
         400,
         200,
         600,
         200,
         600,
         600,
         200,
         600,
         200,
         200,
         400,
         200,
      ], [{
         id: 'o1',
         from: 5,
         to: 15,
         kind: 'gap',
      }])]);
      expect(runChecks(seamLoop, target100, context).counts.sealed).toBe(0);
   });

   it('an opening whose middle lies off the scene rectangle changes no row', () => {
      expect(runChecks(offRectRoom(true), target100, context).issues)
         .toEqual(runChecks(offRectRoom(false), target100, context).issues);
   });

});
