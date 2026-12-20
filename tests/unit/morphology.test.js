import { describe, expect, test } from 'vitest';
import {
   clearBorder,
   closeMask,
   dilate,
   erode,
   openMask,
   removeSmallComponents,
} from '../../src/detect/morphology.js';

/**
 * Make a mask with a rectangle set.
 * @param {number} width - The mask width in pixels.
 * @param {number} height - The mask height in pixels.
 * @param {number[][]} rects - Rectangles as [x, y, w, h].
 * @returns {Uint8Array} A mask with the rectangles set.
 */
function maskOf(width, height, rects) {
   /** @type {Uint8Array} The mask being filled. */
   const mask = new Uint8Array(width * height);
   for (const [x, y, w, h] of rects) {
      for (let row = y; row < y + h; row++) {
         for (let column = x; column < x + w; column++) {
            mask[row * width + column] = 1;
         }
      }
   }
   return mask;
}

/**
 * Count the set pixels.
 * @param {Uint8Array} mask - The mask to count in.
 * @returns {number} How many entries are 1.
 */
function count(mask) {
   return mask.reduce((sum, value) => sum + value, 0);
}

describe('morphology', () => {
   test('dilate grows a pixel to a square and erode shrinks it back', () => {
      /** @type {Uint8Array} A single set pixel. */
      const dot = maskOf(9, 9, [[
         4,
         4,
         1,
         1,
      ]]);
      /** @type {Uint8Array} The grown mask. */
      const grown = dilate(dot, 9, 9, 2);
      expect(count(grown)).toBe(25);
      expect([...erode(grown, 9, 9, 2)]).toEqual([...dot]);
   });

   test('erode treats pixels outside the image as unset', () => {
      expect(count(erode(maskOf(5, 5, [[
         0,
         0,
         5,
         5,
      ]]), 5, 5, 1))).toBe(9);
   });

   test('closeMask fills a 2 px hole and openMask removes a 1 px speck', () => {
      /** @type {Uint8Array} A block with a 2 px hole. */
      const holed = maskOf(20, 20, [[
         2,
         2,
         16,
         16,
      ]]);
      holed[10 * 20 + 10] = 0;
      holed[10 * 20 + 11] = 0;
      expect(closeMask(holed, 20, 20, 2)[10 * 20 + 10]).toBe(1);
      /** @type {Uint8Array} A block and a speck. */
      const specked = maskOf(20, 20, [
         [
            8,
            8,
            8,
            8,
         ],
         [
            1,
            1,
            1,
            1,
         ],
      ]);
      /** @type {Uint8Array} The opened mask. */
      const opened = openMask(specked, 20, 20, 1);
      expect(opened[1 * 20 + 1]).toBe(0);
      expect(opened[10 * 20 + 10]).toBe(1);
   });

   test('closeMask keeps ink that reaches the image edges', () => {
      /** @type {Uint8Array} A 3 px thick bar that runs from the left edge to the right edge. */
      const bar = maskOf(20, 20, [[
         0,
         8,
         20,
         3,
      ]]);
      expect([...closeMask(bar, 20, 20, 2)]).toEqual([...bar]);
   });

   test('closeMask still fills a gap that touches the image edge', () => {
      /** @type {Uint8Array} Two bars at the left edge with a 2 px gap between them. */
      const bars = maskOf(20, 20, [
         [
            0,
            4,
            10,
            3,
         ],
         [
            0,
            9,
            10,
            3,
         ],
      ]);
      expect(closeMask(bars, 20, 20, 2)[7 * 20]).toBe(1);
   });

   test('removeSmallComponents keeps a component at minArea and drops a smaller one', () => {
      /** @type {Uint8Array} A 4 px component, a 3 px one and a diagonal pair that joins as one. */
      const mask = maskOf(20, 10, [
         [
            1,
            1,
            2,
            2,
         ],
         [
            10,
            1,
            3,
            1,
         ],
      ]);
      mask[6 * 20 + 1] = 1;
      mask[7 * 20 + 2] = 1;
      /** @type {Uint8Array} The result. */
      const kept = removeSmallComponents(mask, 20, 10, 4);
      expect(kept[1 * 20 + 1]).toBe(1);
      expect(kept[1 * 20 + 10]).toBe(0);
      expect(kept[6 * 20 + 1]).toBe(0);
      expect(count(removeSmallComponents(mask, 20, 10, 2))).toBe(count(mask));
   });

   test('clearBorder unsets the margin only', () => {
      /** @type {Uint8Array} The result. */
      const cleared = clearBorder(maskOf(10, 10, [[
         0,
         0,
         10,
         10,
      ]]), 10, 10, 2);
      expect(count(cleared)).toBe(36);
      expect(cleared[2 * 10 + 2]).toBe(1);
      expect(cleared[1 * 10 + 5]).toBe(0);
   });

   test('dilate and erode with radius 0 or -1 return an equal new array', () => {
      const input = maskOf(10, 10, [[
         2,
         3,
         4,
         5,
      ]]);
      for (const r of [
         0,
         -1,
      ]) {
         for (const out of [
            dilate(input, 10, 10, r),
            erode(input, 10, 10, r),
         ]) {
            expect(out).toEqual(input);
            expect(out).not.toBe(input);
         }
      }
   });
});
