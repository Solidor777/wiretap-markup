import { MarkupError } from '~/errors.js';

/**
 * @typedef {object} EditBounds - The canvas and level bounds an edit is judged against.
 * @property {number} width - The canvas width in scene px, padding included.
 * @property {number} height - The canvas height in scene px, padding included.
 * @property {number} gridSize - The space size in px.
 * @property {string} levelId - The id of the draft's home level.
 * @property {string[]} levelIds - The ids of every level of the scene.
 */

/**
 * Refuse an edit.
 * @param {string} code - The refusal code.
 * @param {string} text - The short explanation.
 * @returns {never} Never returns.
 * @throws {MarkupError} Always.
 */
export function fail(code, text) {
   throw new MarkupError(code, text);
}

/**
 * Tell whether a value is a finite number.
 * @param {unknown} value - The value to test.
 * @returns {boolean} True for a finite number.
 */
export function isNumber(value) {
   return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Check and round a flat point list.
 * @param {unknown} points - The point list from an op.
 * @param {number} minLength - The fewest numbers allowed.
 * @param {EditBounds} bounds - The canvas bounds.
 * @param {number} [exact] - The exact number count, when fixed.
 * @returns {number[]} The rounded points.
 * @throws {MarkupError} POINTS_INVALID or POINT_OUTSIDE.
 */
export function readPoints(points, minLength, bounds, exact) {
   if (
      !Array.isArray(points) ||
      points.length % 2 !== 0 ||
      points.length < minLength ||
      (exact !== undefined && points.length !== exact) ||
      !points.every(isNumber)
   ) {
      fail('POINTS_INVALID', `points must be ${exact ?? 'an even count of at least ' + minLength} finite numbers`);
   }
   /** @type {number[]} The rounded points. */
   const rounded = points.map(Math.round);
   for (let i = 0; i < rounded.length; i += 2) {
      if (rounded[i] < 0 || rounded[i] > bounds.width || rounded[i + 1] < 0 || rounded[i + 1] > bounds.height) {
         fail('POINT_OUTSIDE', `point (${rounded[i]}, ${rounded[i + 1]}) is outside the canvas`);
      }
   }
   return rounded;
}

/**
 * Read a point index.
 * @param {unknown} at - The index from an op.
 * @param {number} min - The smallest allowed index.
 * @param {number} max - The largest allowed index.
 * @returns {number} The validated index.
 * @throws {MarkupError} INDEX_INVALID.
 */
export function readIndex(at, min, max) {
   if (!Number.isInteger(at) || at < min || at > max) {
      fail('INDEX_INVALID', `at must be an integer from ${min} to ${max}`);
   }
   return at;
}

/**
 * Read a list of level ids. Whether the scene has the levels is judged by the caller or by `map_check`.
 * @param {unknown} levels - The level list from an op.
 * @returns {string[]} A copy of the list.
 * @throws {MarkupError} LEVELS_INVALID unless the list is an array of distinct, non-empty strings.
 */
export function readLevelList(levels) {
   if (
      !Array.isArray(levels) ||
      !levels.every((id) => typeof id === 'string' && id.length > 0) ||
      new Set(levels).size !== levels.length
   ) {
      fail('LEVELS_INVALID', 'levels must be a list of distinct level ids');
   }
   return levels.slice();
}
