import { describe, expect, test } from 'vitest';
import { integralImage, inkMask, luminance } from '../../src/detect/ink.js';
import { blankImage, fillRect } from '../helpers/syntheticImage.js';

describe('ink', () => {
   test('luminance weights the channels by BT.601 and reads transparency as floor', () => {
      /** @type {Uint8ClampedArray} Red, green, blue and a transparent black pixel. */
      const rgba = new Uint8ClampedArray([
         255,
         0,
         0,
         255,
         0,
         255,
         0,
         255,
         0,
         0,
         255,
         255,
         0,
         0,
         0,
         0,
      ]);
      expect([...luminance(rgba, 4, 1)]).toEqual([
         77,
         149,
         29,
         255,
      ]);
   });

   test('integralImage sums every box', () => {
      /** @type {Uint8Array} A 3 x 2 gray image. */
      const gray = new Uint8Array([
         1,
         2,
         3,
         4,
         5,
         6,
      ]);
      /** @type {Float64Array} The summed-area sums of that image. */
      const table = integralImage(gray, 3, 2);
      expect(table.length).toBe(12);
      expect([...table]).toEqual([
         0,
         0,
         0,
         0,
         0,
         1,
         3,
         6,
         0,
         5,
         12,
         21,
      ]);
   });

   test('a 3 px dark line on a light floor is ink and the floor is not', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} A light floor with a dark line. */
      const image = blankImage(40, 40);
      fillRect(image, 0, 18, 40, 3);
      /** @type {Uint8Array} The ink found by a 15 px window. */
      const mask = inkMask(luminance(image.data, 40, 40), 40, 40, { window: 15 });
      expect(mask[19 * 40 + 20]).toBe(1);
      expect(mask[10 * 40 + 20]).toBe(0);
   });

   test('a uniformly dark area is not ink', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} A uniformly dark area. */
      const image = blankImage(100, 100, 40);
      expect(inkMask(luminance(image.data, 100, 100), 100, 100, { window: 25 }).every((v) => v === 0)).toBe(true);
   });
});
