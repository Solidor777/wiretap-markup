import { describe, expect, test } from 'vitest';
import { integralImage, inkMask, luminance } from '../../src/detect/ink.js';
import { blankImage, fillRect } from '../helpers/syntheticImage.js';
import { mulberry32 } from '../helpers/random.js';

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

   test('applies the ratio override', () => {
      // A 15 x 15 field at 150 with 120 in the middle: 120 is 0.8007 of the box mean (33,720 / 225).
      const g = new Uint8Array(225).fill(150);
      g[7 * 15 + 7] = 120;
      expect(inkMask(g, 15, 15, { window: 15 })[7 * 15 + 7]).toBe(0);
      expect(inkMask(g, 15, 15, {
         window: 15,
         ratio: 0.85,
      })[7 * 15 + 7]).toBe(1);
   });

   test('applies the luminance override', () => {
      // A 15 x 15 field at 250 with 220 in the middle. At the default ratio no pixel above 0.72 * 255 can be ink,
      // so both calls use ratio 0.9 (220 is 0.88 of the box mean) and differ only in maxLuma.
      const g = new Uint8Array(225).fill(250);
      g[7 * 15 + 7] = 220;
      expect(inkMask(g, 15, 15, {
         window: 15,
         ratio: 0.9,
      })[7 * 15 + 7]).toBe(0);
      expect(inkMask(g, 15, 15, {
         window: 15,
         ratio: 0.9,
         maxLuma: 230,
      })[7 * 15 + 7]).toBe(1);
   });

   test('rounds an even window up to the next odd box', () => {
      const random = mulberry32(5);
      const w = 40;
      const h = 30;
      const g = Uint8Array.from({ length: w * h }, () => Math.floor(random() * 256));
      const odd = inkMask(g, w, h, { window: 17 });
      expect(odd.some((v) => v === 1)).toBe(true);
      expect(inkMask(g, w, h, { window: 16 })).toEqual(odd);
   });
});
