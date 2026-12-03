import { describe, expect, test } from 'vitest';
import { detectRuns } from '../../src/detect/detect.js';
import { addNoise, blankImage, fillRect, roomsMap } from '../helpers/syntheticImage.js';

/** @type {number[][]} The walls of the standard map as [x0, y0, x1, y1], each with its expected confidence. */
const EXPECTED = [
   [
      100,
      100,
      900,
      100,
   ],
   [
      100,
      100,
      100,
      700,
   ],
   [
      900,
      100,
      900,
      700,
   ],
   [
      100,
      700,
      600,
      700,
   ],
   [
      720,
      700,
      900,
      700,
   ],
   [
      500,
      100,
      500,
      700,
   ],
   [
      560,
      640,
      700,
      500,
   ],
];

/**
 * Whether a run matches an expected run in either direction, every coordinate within a tolerance.
 * @param {number[]} points - The detected points.
 * @param {number[]} expected - The expected points.
 * @param {number} tolerance - The largest coordinate difference.
 * @returns {boolean} True when the run matches.
 */
function matches(points, expected, tolerance) {
   /** @type {number[]} The expected points in the other direction. */
   const reversed = [
      expected[2],
      expected[3],
      expected[0],
      expected[1],
   ];
   return [
      expected,
      reversed,
   ].some((candidate) => {
      return candidate.every((value, index) => Math.abs(points[index] - value) <= tolerance);
   });
}

/**
 * Check that a detection gives the seven runs of the standard map and its one opening.
 * @param {ReturnType<typeof detectRuns>} result - The detection result.
 * @returns {void}
 */
function expectRoomsRuns(result) {
   expect(result.runs).toHaveLength(7);
   expect(result.runs.flatMap((entry) => entry.openings)).toHaveLength(1);
   /** @type {(string | undefined)[]} The confidence of the run matching each expected run. */
   const confidence = EXPECTED.map((expected) => {
      /** @type {ReturnType<typeof detectRuns>['runs']} The matches. */
      const found = result.runs.filter((entry) => matches(entry.points, expected, 8));
      expect(found).toHaveLength(1);
      return found[0].confidence;
   });
   expect(confidence[0]).toBe('high');
   expect(confidence[1]).toBe('high');
   expect(confidence[2]).toBe('high');
   expect(confidence[5]).toBe('high');
   expect(confidence[6]).toBe('low');
   /** @type {ReturnType<typeof detectRuns>['runs'][number]} The middle run. */
   const middle = result.runs.find((entry) => matches(entry.points, EXPECTED[5], 8));
   /** @type {number} The sign of the middle run's direction: 1 when it runs top to bottom. */
   const sign = middle.points[1] < middle.points[3] ? 1 : -1;
   /** @type {number} The offset of the opening's near end from the top end. */
   const from = sign === 1 ? middle.openings[0].from : 600 - middle.openings[0].to;
   /** @type {number} The offset of the opening's far end from the top end. */
   const to = sign === 1 ? middle.openings[0].to : 600 - middle.openings[0].from;
   expect(Math.abs(from - 280)).toBeLessThanOrEqual(8);
   expect(Math.abs(to - 320)).toBeLessThanOrEqual(8);
}

describe('detectRuns', () => {
   test('roomsMap gives seven runs and one opening at the drawn walls', () => {
      expectRoomsRuns(detectRuns(roomsMap(), 50));
   });

   test('roomsMap with grey noise of 20 gives the same seven runs', () => {
      /** @type {ReturnType<typeof roomsMap>} The noisy map. */
      const map = roomsMap();
      addNoise(map, 20, 7);
      expectRoomsRuns(detectRuns(map, 50));
   });

   test('reports the ink share and the segment count', () => {
      /** @type {ReturnType<typeof detectRuns>} The detection of the standard map. */
      const result = detectRuns(roomsMap(), 50);
      expect(result.stats.inkShare).toBeGreaterThan(0.01);
      expect(result.stats.inkShare).toBeLessThan(0.1);
      expect(result.stats.segments).toBeGreaterThanOrEqual(7);
   });

   test('a blank image gives no runs', () => {
      expect(detectRuns(blankImage(400, 300), 50).runs).toEqual([]);
   });

   test('the furniture square gives no run', () => {
      /** @type {ReturnType<typeof blankImage>} A map with only the square. */
      const map = blankImage(1000, 800);
      fillRect(map, 250, 250, 30, 30);
      expect(detectRuns(map, 50).runs).toEqual([]);
   });

   test('detectRuns stops when the signal is aborted', () => {
      /** @type {AbortController} The controller, aborted before the call. */
      const controller = new AbortController();
      controller.abort();
      expect(() => detectRuns(roomsMap(), 50, controller.signal)).toThrow();
   });
});
