import { describe, it, expect } from 'vitest';
import { addNoise, blankImage, drawThickLine, fillRect, roomsMap } from '../helpers/syntheticImage.js';

describe('synthetic images', () => {
   it('blankImage fills every pixel with the gray and an opaque alpha', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The image under test. */
      const image = blankImage(2, 2, 100);
      expect([...image.data]).toEqual([
         100,
         100,
         100,
         255,
         100,
         100,
         100,
         255,
         100,
         100,
         100,
         255,
         100,
         100,
         100,
         255,
      ]);
   });

   it('fillRect clips to the image', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The image under test. */
      const image = blankImage(4, 4, 200);
      fillRect(image, -2, 2, 4, 10, 10);
      expect(image.data[(2 * 4 + 1) * 4]).toBe(10);
      expect(image.data[(2 * 4 + 2) * 4]).toBe(200);
      expect(image.data[(1 * 4 + 0) * 4]).toBe(200);
   });

   it('drawThickLine inks the pixels near the line and none far from it', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The image under test. */
      const image = blankImage(20, 20, 200);
      drawThickLine(image, 2, 2, 17, 17, 4, 10);
      expect(image.data[(10 * 20 + 10) * 4]).toBe(10);
      expect(image.data[(10 * 20 + 11) * 4]).toBe(10);
      expect(image.data[(2 * 20 + 17) * 4]).toBe(200);
   });

   it('addNoise is deterministic for a seed', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The first image. */
      const first = blankImage(8, 8);
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The second image. */
      const second = blankImage(8, 8);
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The third image. */
      const third = blankImage(8, 8);
      addNoise(first, 15, 3);
      addNoise(second, 15, 3);
      addNoise(third, 15, 4);
      expect([...first.data]).toEqual([...second.data]);
      expect([...first.data]).not.toEqual([...third.data]);
      expect([...first.data].some((value, index) => index % 4 !== 3 && value !== 235)).toBe(true);
   });

   it('roomsMap draws ink on each wall centre line and leaves the door gap as floor', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The map under test. */
      const map = roomsMap();
      /**
       * Read the gray of one pixel.
       * @param {number} x - The column.
       * @param {number} y - The row.
       * @returns {number} The red channel of the pixel.
       */
      const at = (x, y) => map.data[(y * map.width + x) * 4];
      expect([
         map.width,
         map.height,
      ]).toEqual([
         1000,
         800,
      ]);
      expect([
         at(500, 200),
         at(500, 400),
         at(306, 100),
         at(660, 700),
         at(265, 265),
         at(400, 400),
      ]).toEqual([
         25,
         235,
         235,
         235,
         25,
         235,
      ]);
   });

   it('roomsMap inks the corners, the diagonal and stops each wall at its gap edge', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} The map under test. */
      const map = roomsMap();
      /**
       * Read the gray of one pixel.
       * @param {number} x - The column.
       * @param {number} y - The row.
       * @returns {number} The red channel of the pixel.
       */
      const at = (x, y) => map.data[(y * map.width + x) * 4];
      expect([
         at(100, 100),
         at(900, 700),
         at(100, 400),
         at(900, 400),
         at(630, 570),
         at(299, 96),
         at(300, 96),
         at(300, 106),
         at(500, 379),
         at(500, 380),
         at(500, 419),
         at(500, 420),
      ]).toEqual([
         25,
         25,
         25,
         25,
         25,
         25,
         235,
         235,
         25,
         235,
         235,
         25,
      ]);
   });
});
