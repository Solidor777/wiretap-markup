import { describe, expect, test } from 'vitest';
import { dropSimplePixels, padMask, pruneSpurs, thin, unpadMask } from '../../src/detect/thin.js';
import { isConnected, setPixels } from '../helpers/mask.js';
import { mulberry32 } from '../helpers/random.js';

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

describe('thin', () => {
   test('thin turns a 5 px bar into a one pixel line on its middle rows', () => {
      /** @type {Uint8Array} The input bar. */
      const mask = barMask(60, 20, {
         x: 5,
         y: 8,
         w: 50,
         h: 5,
      });
      /** @type {Uint8Array} The thinned result. */
      const skeleton = thin(mask, 60, 20);
      /** @type {Set<number>} The rows holding skeleton pixels. */
      const rows = new Set(setPixels(skeleton, 60).map(([, y]) => y));
      expect([...rows].every((y) => y >= 9 && y <= 11)).toBe(true);
      expect(setPixels(skeleton, 60).length).toBeGreaterThanOrEqual(44);
   });

   test('thin keeps an L shape connected', () => {
      /** @type {Uint8Array} The input L. */
      const mask = barMask(60, 60, {
         x: 5,
         y: 5,
         w: 5,
         h: 45,
      });
      for (let y = 45; y < 50; y++) {
         for (let x = 5; x < 50; x++) {
            mask[y * 60 + x] = 1;
         }
      }
      /** @type {Uint8Array} The thinned result. */
      const skeleton = thin(mask, 60, 60);
      expect(isConnected(skeleton, 60, 60)).toBe(true);
      expect(setPixels(skeleton, 60).length).toBeGreaterThanOrEqual(70);
   });

   test('pruneSpurs removes a 4 px branch and keeps the main line', () => {
      /** @type {Uint8Array} A line with a 4 px branch down from its middle. */
      const skeleton = runsMask(50, 20, [
         [
            5,
            10,
            45,
            10,
         ],
         [
            25,
            11,
            25,
            14,
         ],
      ]);
      /** @type {Uint8Array} The pruned skeleton. */
      const pruned = pruneSpurs(skeleton, 50, 20, 5);
      /** @type {number[][]} The pixels left. */
      const pixels = setPixels(pruned, 50);
      // At most a one pixel dent remains where the branch left the line.
      expect(pixels.every(([, y]) => y === 10 || y === 11)).toBe(true);
      expect(pixels.filter(([, y]) => y === 11).length).toBeLessThanOrEqual(1);
      expect(isConnected(pruned, 50, 20)).toBe(true);
      expect(pixels.length).toBeGreaterThanOrEqual(40);
   });

   test('pruneSpurs keeps a branch longer than the limit', () => {
      /** @type {Uint8Array} A line with a 4 px branch. */
      const skeleton = runsMask(50, 20, [
         [
            5,
            10,
            45,
            10,
         ],
         [
            25,
            11,
            25,
            14,
         ],
      ]);
      expect(setPixels(pruneSpurs(skeleton, 50, 20, 2), 50).some(([, y]) => y === 14)).toBe(true);
   });

   test('pruneSpurs keeps the longer of two short arms on one junction, whichever way the image is flipped', () => {
      /** @type {number} The mask width. */
      const width = 50;
      /** @type {number} The mask height. */
      const height = 20;
      /** @type {Uint8Array} A long line that forks into a 4 px and a 3 px diagonal arm at (30, 10). */
      const skeleton = runsMask(width, height, [
         [
            5,
            10,
            30,
            10,
         ],
         [
            31,
            9,
            31,
            9,
         ],
         [
            32,
            8,
            32,
            8,
         ],
         [
            33,
            7,
            33,
            7,
         ],
         [
            34,
            6,
            34,
            6,
         ],
         [
            31,
            11,
            31,
            11,
         ],
         [
            32,
            12,
            32,
            12,
         ],
         [
            33,
            13,
            33,
            13,
         ],
      ]);
      /** @type {number[][]} The pixels left by pruning the original. */
      const kept = setPixels(pruneSpurs(skeleton, width, height, 5), width);
      expect(kept).toContainEqual([
         34,
         6,
      ]);
      expect(kept).not.toContainEqual([
         33,
         13,
      ]);
      /** @type {Uint8Array} The skeleton mirrored top to bottom. */
      const flipped = new Uint8Array(skeleton.length);
      for (let y = 0; y < height; y++) {
         for (let x = 0; x < width; x++) {
            flipped[(height - 1 - y) * width + x] = skeleton[y * width + x];
         }
      }
      /** @type {number[][]} The pixels left by pruning the mirror, mirrored back. */
      const keptFlipped = setPixels(pruneSpurs(flipped, width, height, 5), width).map(([x, y]) => [
         x,
         height - 1 - y,
      ]);
      /**
       * Order pixels by row, then column.
       * @param {number[]} a - The first pixel as [x, y].
       * @param {number[]} b - The second pixel as [x, y].
       * @returns {number} The sort order.
       */
      const byPixel = (a, b) => a[1] - b[1] || a[0] - b[0];
      expect(keptFlipped.sort(byPixel)).toEqual(kept.sort(byPixel));
   });

   test('pruneSpurs keeps both arms when two short arms on one junction are equally long', () => {
      /** @type {Uint8Array} A long line that forks into two 3 px diagonal arms at (30, 10). */
      const skeleton = runsMask(50, 20, [
         [
            5,
            10,
            30,
            10,
         ],
         [
            31,
            9,
            31,
            9,
         ],
         [
            32,
            8,
            32,
            8,
         ],
         [
            33,
            7,
            33,
            7,
         ],
         [
            31,
            11,
            31,
            11,
         ],
         [
            32,
            12,
            32,
            12,
         ],
         [
            33,
            13,
            33,
            13,
         ],
      ]);
      /** @type {number[][]} The pixels left by pruning. */
      const kept = setPixels(pruneSpurs(skeleton, 50, 20, 5), 50);
      expect(kept).toContainEqual([
         33,
         7,
      ]);
      expect(kept).toContainEqual([
         33,
         13,
      ]);
   });

   test('pruneSpurs keeps a free-standing line shorter than the limit', () => {
      /** @type {Uint8Array} A short line. */
      const skeleton = runsMask(20, 5, [[
         3,
         2,
         8,
         2,
      ]]);
      expect(setPixels(pruneSpurs(skeleton, 20, 5, 10), 20).length).toBe(6);
   });

   test('padMask and unpadMask round-trip thin and tiny masks', () => {
      const random = mulberry32(11);
      for (const [w, h] of [
         [
            5,
            4,
         ],
         [
            1,
            1,
         ],
         [
            1,
            6,
         ],
         [
            6,
            1,
         ],
      ]) {
         const m = Uint8Array.from({ length: w * h }, () => [
            0,
            1,
            255,
         ][Math.floor(random() * 3)]);
         const { padded, stride, rows } = padMask(m, w, h);
         expect(stride).toBe(w + 2);
         expect(rows).toBe(h + 2);
         expect(padded.length).toBe(stride * rows);
         expect(Array.from(unpadMask(padded, w, h))).toEqual(Array.from(m, (v) => (v ? 1 : 0)));
         for (let y = 0; y < rows; y++) {
            for (let x = 0; x < stride; x++) {
               if (x === 0 || y === 0 || x === stride - 1 || y === rows - 1) {
                  expect(padded[y * stride + x], `${w}x${h} border ${x},${y}`).toBe(0);
               }
            }
         }
      }
   });

   test('dropSimplePixels leaves thin output unchanged', () => {
      const bar = barMask(60, 20, {
         x: 5,
         y: 8,
         w: 50,
         h: 5,
      });
      const ell = barMask(60, 60, {
         x: 5,
         y: 5,
         w: 5,
         h: 45,
      });
      for (let y = 45; y < 50; y++) {
         for (let x = 5; x < 50; x++) {
            ell[y * 60 + x] = 1;
         }
      }
      for (const [m, w, h] of [
         [
            bar,
            60,
            20,
         ],
         [
            ell,
            60,
            60,
         ],
      ]) {
         expect(dropSimplePixels(thin(m, w, h), w, h)).toEqual(thin(m, w, h));
      }
   });

   test('dropSimplePixels removes only the corner pixel of a 4-connected one-pixel L', () => {
      // The elbow, where the two arms meet, is the one place the line is two pixels thick across its diagonal.
      const ell = runsMask(20, 20, [
         [
            5,
            5,
            5,
            14,
         ],
         [
            5,
            14,
            14,
            14,
         ],
      ]);
      const out = dropSimplePixels(ell, 20, 20);
      const expected = Uint8Array.from(ell);
      expected[14 * 20 + 5] = 0;
      expect(out).toEqual(expected);
      expect(isConnected(out, 20, 20)).toBe(true);
   });

   test('pruneSpurs applied twice equals once', () => {
      const skeleton = runsMask(50, 20, [
         [
            5,
            10,
            45,
            10,
         ],
         [
            25,
            11,
            25,
            14,
         ],
      ]);
      const once = pruneSpurs(skeleton, 50, 20, 5);
      expect(once).not.toEqual(skeleton);
      expect(pruneSpurs(once, 50, 20, 5)).toEqual(once);
   });
});
