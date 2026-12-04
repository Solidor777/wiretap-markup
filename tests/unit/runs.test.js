import { describe, expect, test } from 'vitest';
import {
   dropBorderSegments,
   mergeCollinear,
   polylinesToSegments,
   rateRuns,
   weldEnds,
} from '../../src/detect/runs.js';

/**
 * Make a segment.
 * @param {number} x0 - The start x.
 * @param {number} y0 - The start y.
 * @param {number} x1 - The end x.
 * @param {number} y1 - The end y.
 * @returns {{ x0: number, y0: number, x1: number, y1: number }} The segment.
 */
function seg(x0, y0, x1, y1) {
   return {
      x0,
      y0,
      x1,
      y1,
   };
}

/**
 * Make a run without openings.
 * @param {number[]} points - The run's points [x0, y0, x1, y1].
 * @returns {{ points: number[], openings: never[] }} The run, with no openings.
 */
function run(points) {
   return {
      points,
      openings: [],
   };
}

describe('polylinesToSegments', () => {
   test('turns each edge into a segment and drops the short ones', () => {
      expect(polylinesToSegments([
         [
            0,
            0,
            100,
            0,
            100,
            10,
         ],
         [
            0,
            50,
            200,
            50,
         ],
      ], 20)).toEqual([
         seg(0, 0, 100, 0),
         seg(0, 50, 200, 50),
      ]);
   });
});

describe('mergeCollinear', () => {
   test('bridges a small gap, records a door-sized gap and separates a wide one', () => {
      /** @type {ReturnType<typeof seg>[]} The segments on one line. */
      const segments = [
         seg(0, 0, 200, 0),
         seg(210, 0, 400, 0),
         seg(440, 0, 600, 0),
         seg(700, 0, 900, 0),
      ];
      expect(mergeCollinear(segments, {
         angleTolDeg: 3,
         lineTol: 5,
         bridgeGap: 22.5,
         openingGap: 80,
      })).toEqual([
         {
            points: [
               0,
               0,
               600,
               0,
            ],
            openings: [{
               from: 400,
               to: 440,
            }],
         },
         {
            points: [
               700,
               0,
               900,
               0,
            ],
            openings: [],
         },
      ]);
   });

   test('keeps parallel lines apart and runs a vertical run top to bottom', () => {
      /** @type {ReturnType<typeof seg>[]} Two vertical lines 40 px apart, the first drawn upward. */
      const segments = [
         seg(10, 300, 10, 0),
         seg(50, 0, 50, 300),
      ];
      expect(mergeCollinear(segments, {
         angleTolDeg: 3,
         lineTol: 5,
         bridgeGap: 22.5,
         openingGap: 80,
      })).toEqual([
         run([
            10,
            0,
            10,
            300,
         ]),
         run([
            50,
            0,
            50,
            300,
         ]),
      ]);
   });
});

describe('weldEnds', () => {
   test('joins two corner ends at their mean and moves a T end onto the crossing wall', () => {
      /** @type {ReturnType<typeof run>[]} A corner with a 6 px miss and a T whose stem stops 5 px short. */
      const runs = [
         run([
            0,
            0,
            100,
            0,
         ]),
         run([
            100,
            6,
            100,
            200,
         ]),
         run([
            300,
            0,
            500,
            0,
         ]),
         run([
            400,
            5,
            400,
            100,
         ]),
      ];
      /** @type {ReturnType<typeof run>[]} The welded runs. */
      const welded = weldEnds(runs, 12);
      expect(welded[0].points).toEqual([
         0,
         0,
         100,
         3,
      ]);
      expect(welded[1].points).toEqual([
         100,
         3,
         100,
         200,
      ]);
      expect(welded[2].points).toEqual([
         300,
         0,
         500,
         0,
      ]);
      expect(welded[3].points).toEqual([
         400,
         0,
         400,
         100,
      ]);
   });

   test('never welds the two ends of one run to each other', () => {
      expect(weldEnds([run([
         0,
         0,
         5,
         0,
      ])], 12)[0].points).toEqual([
         0,
         0,
         5,
         0,
      ]);
   });

   test('keeps an opening at the same place in the plane when the first end moves', () => {
      /** @type {{ points: number[], openings: { from: number, to: number }[] }} A run with an opening. */
      const opened = {
         points: [
            0,
            10,
            200,
            10,
         ],
         openings: [{
            from: 100,
            to: 140,
         }],
      };
      /** @type {ReturnType<typeof weldEnds>} The result of welding to a wall 10 px from the start. */
      const welded = weldEnds([
         opened,
         run([
            10,
            0,
            10,
            100,
         ]),
      ], 12);
      expect(welded[0].points).toEqual([
         10,
         10,
         200,
         10,
      ]);
      expect(welded[0].openings).toEqual([{
         from: 90,
         to: 130,
      }]);
   });
});

describe('rateRuns', () => {
   test('marks a long run and a run touching a perpendicular wall high, a lone short run low', () => {
      /** @type {ReturnType<typeof rateRuns>} The rated runs. */
      const rated = rateRuns(
         [
            run([
               0,
               0,
               600,
               0,
            ]),
            run([
               0,
               100,
               100,
               100,
            ]),
            run([
               95,
               100,
               95,
               250,
            ]),
            run([
               700,
               0,
               760,
               0,
            ]),
            run([
               700,
               10,
               770,
               10,
            ]),
            run([
               1000,
               1000,
               1100,
               1000,
            ]),
         ],
         {
            longLength: 300,
            touchRadius: 25,
         },
      );
      expect(rated.map((entry) => entry.confidence)).toEqual([
         'high',
         'high',
         'high',
         'low',
         'low',
         'low',
      ]);
   });

   test('does not count a touching run at a small angle', () => {
      /** @type {ReturnType<typeof rateRuns>} The rated runs. */
      const rated = rateRuns([
         run([
            0,
            0,
            100,
            0,
         ]),
         run([
            100,
            5,
            200,
            20,
         ]),
      ], {
         longLength: 300,
         touchRadius: 25,
      });
      expect(rated.map((entry) => entry.confidence)).toEqual([
         'low',
         'low',
      ]);
   });
});

describe('dropBorderSegments', () => {
   test('drops the map frame and keeps an inner wall', () => {
      /** @type {ReturnType<typeof seg>[]} Frame lines on all four edges and an inner wall. */
      const frame = [
         seg(10, 5, 990, 5),
         seg(10, 795, 990, 795),
         seg(4, 10, 4, 790),
         seg(996, 10, 996, 790),
      ];
      /** @type {ReturnType<typeof seg>} An inner wall. */
      const inner = seg(100, 100, 900, 100);
      /** @type {ReturnType<typeof seg>} A line that starts at the edge but runs inward. */
      const inward = seg(5, 5, 5, 400);
      expect(dropBorderSegments([
         ...frame,
         inner,
         seg(300, 0, 500, 400),
      ], 1000, 800, 25)).toEqual([
         inner,
         seg(300, 0, 500, 400),
      ]);
      expect(dropBorderSegments([inward], 1000, 800, 25)).toEqual([]);
   });
});
