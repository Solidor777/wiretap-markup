import { describe, expect, test } from 'vitest';
import { thin } from '../../src/detect/thin.js';
import { simplifyPolyline, traceSkeleton } from '../../src/detect/trace.js';
import { setPixels } from '../helpers/mask.js';

/**
 * Make a mask with a filled rectangle.
 * @param {number} width - The mask width in pixels.
 * @param {number} height - The mask height in pixels.
 * @param {{x: number, y: number, w: number, h: number}} rect - The rectangle.
 * @returns {Uint8Array} The filled mask.
 */
function barMask(width, height, rect) {
   /** @type {Uint8Array} The mask being filled. */
   const mask = new Uint8Array(width * height);
   for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
         mask[y * width + x] = 1;
      }
   }
   return mask;
}

/**
 * Make a skeleton from pixel runs.
 * @param {number} width - The mask width in pixels.
 * @param {number} height - The mask height in pixels.
 * @param {number[][]} runs - Runs as [x0, y0, x1, y1], horizontal or vertical.
 * @returns {Uint8Array} The filled mask.
 */
function runsMask(width, height, runs) {
   /** @type {Uint8Array} The mask being filled. */
   const mask = new Uint8Array(width * height);
   for (const [x0, y0, x1, y1] of runs) {
      for (let y = y0; y <= y1; y++) {
         for (let x = x0; x <= x1; x++) {
            mask[y * width + x] = 1;
         }
      }
   }
   return mask;
}

describe('traceSkeleton', () => {
   test('traceSkeleton returns one polyline for a line and three for a T junction', () => {
      /** @type {number[][]} The line's polylines. */
      const line = traceSkeleton(runsMask(40, 20, [[
         5,
         10,
         30,
         10,
      ]]), 40, 20);
      expect(line.length).toBe(1);
      expect(line[0].slice(0, 2)).toEqual([
         5.5,
         10.5,
      ]);
      expect(line[0].slice(-2)).toEqual([
         30.5,
         10.5,
      ]);
      expect(line[0].length).toBe(2 * 26);
      /** @type {number[][]} The T's polylines. */
      const tee = traceSkeleton(
         runsMask(40, 30, [
            [
               5,
               10,
               35,
               10,
            ],
            [
               20,
               11,
               20,
               25,
            ],
         ]),
         40,
         30,
      );
      expect(tee.length).toBe(3);
   });

   test('traceSkeleton traces a closed square loop once', () => {
      /** @type {number[][]} The loop's polylines. */
      const loops = traceSkeleton(
         runsMask(30, 30, [
            [
               5,
               5,
               20,
               5,
            ],
            [
               5,
               20,
               20,
               20,
            ],
            [
               5,
               5,
               5,
               20,
            ],
            [
               20,
               5,
               20,
               20,
            ],
         ]),
         30,
         30,
      );
      expect(loops.length).toBe(1);
      /** @type {number[]} The traced ring. */
      const loop = loops[0];
      expect(loop.slice(0, 2)).toEqual(loop.slice(-2));
      // The four corner pixels are simple points and are dropped before tracing.
      expect(loop.length / 2).toBe(1 + 4 * 15 - 4);
   });

   test('traceSkeleton visits every pixel of a thinned thick wall once, as one line', () => {
      /** @type {Uint8Array} The skeleton of a 5 px bar. */
      const skeleton = thin(barMask(60, 20, {
         x: 5,
         y: 8,
         w: 50,
         h: 5,
      }), 60, 20);
      /** @type {number[][]} The polylines. */
      const lines = traceSkeleton(skeleton, 60, 20);
      expect(lines.length).toBe(1);
      expect(lines[0].length / 2).toBe(setPixels(skeleton, 60).length);
   });

   test('the three polylines of a T share one end point', () => {
      const tee = traceSkeleton(
         runsMask(40, 30, [
            [
               5,
               10,
               35,
               10,
            ],
            [
               20,
               11,
               20,
               25,
            ],
         ]),
         40,
         30,
      );
      expect(tee.length).toBe(3);
      const ends = tee.map((line) => [
         line.slice(0, 2).join(','),
         line.slice(-2).join(','),
      ]);
      const shared = ends[0].filter((point) => ends.every((pair) => pair.includes(point)));
      expect(shared).toHaveLength(1);
   });

   test('traceSkeleton returns nothing for an empty skeleton', () => {
      expect(traceSkeleton(new Uint8Array(100), 10, 10)).toEqual([]);
   });
});

describe('simplifyPolyline', () => {
   test('simplifyPolyline reduces a straight run of 100 points to its two ends and keeps a corner', () => {
      /** @type {number[]} A straight run of 100 points. */
      const line = Array.from({ length: 100 }, (_, i) => [
         i,
         0,
      ]).flat();
      expect(simplifyPolyline(line, 1.5)).toEqual([
         0,
         0,
         99,
         0,
      ]);
      expect(simplifyPolyline([
         0,
         0,
         50,
         0,
         50,
         50,
      ], 1.5)).toEqual([
         0,
         0,
         50,
         0,
         50,
         50,
      ]);
   });

   test('simplifyPolyline drops a point within epsilon and keeps one beyond it', () => {
      expect(simplifyPolyline([
         0,
         0,
         5,
         1,
         10,
         0,
      ], 1.5)).toEqual([
         0,
         0,
         10,
         0,
      ]);
      expect(simplifyPolyline([
         0,
         0,
         5,
         2,
         10,
         0,
      ], 1.5)).toEqual([
         0,
         0,
         5,
         2,
         10,
         0,
      ]);
   });
});
