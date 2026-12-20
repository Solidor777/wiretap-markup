import { describe, it, expect } from 'vitest';
import { ISSUE_ROWS_MAX, runChecks } from '~/check/checks.js';
import { pointAtOffset, polylineLength, projectOnPolyline, slicePolyline } from '~/draft/geometry.js';
import { mulberry32 } from '../helpers/random.js';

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
/** @type {number[][]} The corners of the room from 200 to 600, clockwise from the top left. */
const ROOM_CORNERS = [
   [
      200,
      200,
   ],
   [
      600,
      200,
   ],
   [
      600,
      600,
   ],
   [
      200,
      600,
   ],
];

/**
 * Build the room from 200 to 600 as one closed run or as four welded runs, with at most one gap.
 * @param {number} runs - How many runs make the room: 1 or 4.
 * @param {boolean} reversed - Whether the walls run anticlockwise from the top left corner.
 * @param {{ side: number, from: number, to: number }} [gap] - The wall that holds the gap (0 to 3, in run order) and
 * the gap's offsets from that wall's start in px; no gap by default.
 * @returns {import('~/draft/model.js').Draft} The draft.
 */
function squareRoom(runs, reversed, gap) {
   /** @type {number[][]} The corners in run order. */
   const corners = reversed ? [
      ROOM_CORNERS[0],
      ...ROOM_CORNERS.slice(1).reverse(),
   ] : ROOM_CORNERS;
   /**
    * Build the gap opening on a wall, when that wall holds the gap.
    * @param {number} side - The wall's index in run order.
    * @param {number} start - The run offset of that wall's start.
    * @returns {import('~/draft/model.js').Opening[]} The gap, or no opening.
    */
   const openingsOn = (side, start) => {
      if (!gap || gap.side !== side) {
         return [];
      }
      return [{
         id: 'o1',
         from: start + gap.from,
         to: start + gap.to,
         kind: 'gap',
      }];
   };
   if (runs === 1) {
      return draftOf([wall('r1', [
         ...corners.flat(),
         ...corners[0],
      ], [
         0,
         1,
         2,
         3,
      ].flatMap((side) => openingsOn(side, side * 400)))]);
   }
   return draftOf(corners.map((corner, side) => wall(`r${side + 1}`, [
      ...corner,
      ...corners[(side + 1) % 4],
   ], openingsOn(side, 0))));
}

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

/** @type {number} The weld distance of `target`: max(4, 50 / 8). */
const WELD = 6.25;

/**
 * Build a seeded random draft: 2 to 12 wall runs of 2 to 6 points inside `target`, about one run in five of zero
 * length, some runs ending within the weld distance of an earlier run, and one door per run at random offsets.
 * @param {number} seed - The generator seed.
 * @returns {import('~/draft/model.js').Draft} The random draft with fresh id counters.
 */
function randomDraft(seed) {
   /** @type {() => number} The seeded generator. */
   const random = mulberry32(seed);
   /** @type {number} The number of runs. */
   const count = 2 + Math.floor(random() * 11);
   /** @type {import('~/draft/model.js').Run[]} The runs built so far. */
   const runs = [];
   for (let i = 0; i < count; i += 1) {
      /** @type {number[]} The run's flat points. */
      const points = [];
      if (random() < 0.2) {
         /** @type {number} The x of both points. */
         const x = Math.round(random() * 1000);
         /** @type {number} The y of both points. */
         const y = Math.round(random() * 1000);
         points.push(x, y, x, y);
      } else {
         /** @type {number} The number of points. */
         const pointCount = 2 + Math.floor(random() * 5);
         for (let p = 0; p < pointCount; p += 1) {
            points.push(Math.round(random() * 1000), Math.round(random() * 1000));
         }
         if (runs.length > 0 && random() < 0.4) {
            /** @type {number[]} The points of the earlier run this one ends near. */
            const host = runs[Math.floor(random() * runs.length)].points;
            /** @type {{ x: number, y: number }} A point on the earlier run. */
            const near = pointAtOffset(host, random() * polylineLength(host));
            /** @type {number} The direction of the small offset from that point. */
            const angle = random() * 2 * Math.PI;
            /** @type {number} The offset's length, either side of the weld distance. */
            const shift = random() * 2 * WELD;
            points[points.length - 2] = near.x + Math.cos(angle) * shift;
            points[points.length - 1] = near.y + Math.sin(angle) * shift;
         }
      }
      /** @type {number} The run's length. */
      const length = polylineLength(points);
      /** @type {number} The door's start offset. */
      const from = random() * length;
      runs.push(wall('r' + (i + 1), points, [{
         id: 'o' + (i + 1),
         from,
         to: Math.min(length, from + random() * 60),
         kind: 'door',
      }]));
   }
   return draftOf(runs);
}

/**
 * Compute the loose and unhosted rows of a draft on `target` by brute force: every end against the rectangle edge,
 * its own run beyond two weld distances and every other run, with no prefilter.
 * @param {import('~/draft/model.js').Draft} draft - The draft whose run ends and openings are examined.
 * @returns {(string | number)[][]} The loose rows, then the unhosted rows, in run order.
 */
function oracleRows(draft) {
   /** @type {import('~/check/checks.js').RunEnd[]} Every run end with its loose flag, in run order. */
   const ends = [];
   for (const run of draft.runs) {
      /** @type {number} The run's length. */
      const length = polylineLength(run.points);
      /** @type {number} The index of the last coordinate pair. */
      const last = run.points.length - 2;
      for (const start of [
         true,
         false,
      ]) {
         /** @type {number} The end's x. */
         const x = run.points[start ? 0 : last];
         /** @type {number} The end's y. */
         const y = run.points[start ? 1 : last + 1];
         /** @type {boolean} Whether the end is within the weld distance of an edge of the rectangle. */
         const edge = Math.abs(x) <= WELD || Math.abs(x - 1000) <= WELD || Math.abs(y) <= WELD ||
            Math.abs(y - 1000) <= WELD;
         /** @type {boolean} Whether the own run beyond two weld distances meets the end. */
         const own = length > 2 * WELD && projectOnPolyline(start
            ? slicePolyline(run.points, 2 * WELD, length)
            : slicePolyline(run.points, 0, length - 2 * WELD), x, y).distance <= WELD;
         /** @type {boolean} Whether another run meets the end. */
         const other = draft.runs.some((candidate) => candidate !== run &&
            projectOnPolyline(candidate.points, x, y).distance <= WELD);
         ends.push({
            run,
            start,
            x,
            y,
            loose: !(edge || own || other),
         });
      }
   }
   /** @type {(string | number)[][]} The loose rows. */
   const loose = ends.filter((end) => end.loose).map((end) => [
      'loose',
      end.run.id,
      Math.round(end.x),
      Math.round(end.y),
   ]);
   /** @type {(string | number)[][]} The unhosted rows. */
   const unhosted = [];
   for (const run of draft.runs) {
      /** @type {number} The run's length. */
      const length = polylineLength(run.points);
      /** @type {boolean} Whether the run's start is loose. */
      const startLoose = ends.find((end) => end.run === run && end.start).loose;
      /** @type {boolean} Whether the run's last point is loose. */
      const endLoose = ends.find((end) => end.run === run && !end.start).loose;
      for (const opening of run.openings) {
         if ((startLoose && opening.from <= WELD) || (endLoose && opening.to >= length - WELD)) {
            unhosted.push([
               'unhosted',
               opening.id,
            ]);
         }
      }
   }
   return [
      ...loose,
      ...unhosted,
   ];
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

   /** @type {number[][]} Narrow gaps on the top wall of the room from 200 to 600, as [from, to] in px. */
   const narrowGaps = [
      [
         5,
         15,
      ],
      [
         0,
         20,
      ],
      [
         5,
         30,
      ],
   ];

   it.each(narrowGaps)('a %i-%i px gap that starts at the corner of a one-run room opens the room', (from, to) => {
      const cornerLoop = draftOf([wall('r1', [
         200,
         200,
         600,
         200,
         600,
         600,
         200,
         600,
         200,
         200,
      ], [{
         id: 'o1',
         from,
         to,
         kind: 'gap',
      }])]);
      expect(runChecks(cornerLoop, target100, context).counts.sealed).toBe(0);
   });

   it.each(narrowGaps)('a %i-%i px gap that starts at the corner of a four-run room opens the room', (from, to) => {
      const fourRuns = draftOf([
         wall('r1', [
            200,
            200,
            600,
            200,
         ], [{
            id: 'o1',
            from,
            to,
            kind: 'gap',
         }]),
         ...roomSides().slice(1),
         wall('r5', [
            200,
            600,
            200,
            200,
         ]),
      ]);
      expect(runChecks(fourRuns, target100, context).counts.sealed).toBe(0);
   });

   it.each(narrowGaps)('a gap as wide as %i-%i px in the middle of a four-run room wall opens the room', (from, to) => {
      const midWall = draftOf([
         wall('r1', [
            200,
            200,
            600,
            200,
         ], [{
            id: 'o1',
            from: 200 + from,
            to: 200 + to,
            kind: 'gap',
         }]),
         ...roomSides().slice(1),
         wall('r5', [
            200,
            600,
            200,
            200,
         ]),
      ]);
      expect(runChecks(midWall, target100, context).counts.sealed).toBe(0);
   });

   /** @type {(number | boolean)[][]} The room shapes: [runs, reversed]. */
   const roomShapes = [
      [
         1,
         false,
      ],
      [
         1,
         true,
      ],
      [
         4,
         false,
      ],
      [
         4,
         true,
      ],
   ];

   it.each(roomShapes)('the closed %i-run room with no gap (anticlockwise: %s) reads sealed', (runs, reversed) => {
      expect(runChecks(squareRoom(runs, reversed), target100, context).counts.sealed).toBe(1);
   });

   // Every gap 1 to 30 px wide whose ends lie within 50 px of a corner, on a 2 px step of its start and a 1 px step
   // of its width; farther along the wall, every sixth px of start and fifth px of width, since the 25 px cells repeat.
   it.each(roomShapes)('any narrow gap on a wall of the %i-run room (anticlockwise: %s) opens it', (runs, reversed) => {
      const sealed = [];
      for (let side = 0; side < 4; side++) {
         for (let width = 1; width <= 30; width++) {
            for (let from = 0; from + width <= 400; from += 2) {
               const nearCorner = from < 50 || from + width > 350;
               if (nearCorner || (from % 6 === 0 && width % 5 === 1)) {
                  const draft = squareRoom(runs, reversed, {
                     side,
                     from,
                     to: from + width,
                  });
                  if (runChecks(draft, target100, context).counts.sealed !== 0) {
                     sealed.push(`side ${side}, ${from}-${from + width}`);
                  }
               }
            }
         }
      }
      expect(sealed).toEqual([]);
   });

   it('a gap at the end of a four-run room top run, whose right run is welded by its start, opens it', () => {
      expect(runChecks(squareRoom(4, false, {
         side: 0,
         from: 385,
         to: 395,
      }), target100, context).counts.sealed).toBe(0);
   });

   it('an opening whose middle lies off the scene rectangle neither throws nor changes a row', () => {
      expect(runChecks(offRectRoom(true), target100, context).issues)
         .toEqual(runChecks(offRectRoom(false), target100, context).issues);
   });

   it('a room whose only opening is a secret door is not sealed', () => {
      const draft = room();
      draft.runs[0].openings.push({
         id: 'o1',
         from: 75,
         to: 125,
         kind: 'secret',
      });
      const report = runChecks(draft, target, context);
      expect(report.counts.sealed).toBe(0);
   });

   it('a room whose only opening is a window is sealed, since windows block with doors open', () => {
      expect(runChecks(room({ window: true }), target, context).counts.sealed).toBe(1);
   });

   it('a window whose two sides join with everything shut gives a leak row', () => {
      expect(runChecks(room({
         window: true,
         gap: 30,
      }), target, context).issues).toContainEqual([
         'leak',
         'o2',
      ]);
   });

   it('a window between two enclosed rooms gets no inside row', () => {
      const draft = room({ window: true });
      draft.runs.push(wall('r5', [
         400,
         200,
         600,
         200,
         600,
         400,
         400,
         400,
      ]));
      const report = runChecks(draft, target, context);
      expect(report.counts.inside).toBe(0);
   });

   it('a window with both sides outside gets no inside row', () => {
      const draft = draftOf([wall('r1', [
         200,
         500,
         600,
         500,
      ], [{
         id: 'o1',
         from: 175,
         to: 225,
         kind: 'window',
      }])]);
      const report = runChecks(draft, target, context);
      expect(report.counts.inside).toBe(0);
   });

   it('a second run lying over the cells of a left-open opening still blocks them', () => {
      const draft = room();
      draft.runs[0].openings.push({
         id: 'o1',
         from: 95,
         to: 105,
         kind: 'gap',
      });
      draft.runs.push(wall('r5', [
         280,
         200,
         320,
         200,
      ]));
      expect(runChecks(draft, target, context).counts.sealed).toBe(1);
   });

   it('loose and unhosted rows equal a brute-force oracle on 50 seeded random drafts', () => {
      for (let seed = 1; seed <= 50; seed += 1) {
         const draft = randomDraft(seed);
         const report = runChecks(draft, target, context);
         const rows = report.issues.filter((issue) => issue[0] === 'loose' || issue[0] === 'unhosted');
         expect(rows, 'seed ' + seed).toEqual(oracleRows(draft));
         expect(report.counts.loose + report.counts.unhosted, 'seed ' + seed).toBe(rows.length);
      }
   });
});
