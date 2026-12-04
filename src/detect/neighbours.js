/**
 * The 8-neighbourhood of a skeleton pixel, shared by the thinning and tracing stages (`thin.js`, `trace.js`).
 */

/** @type {number[][]} The eight neighbour offsets as [dx, dy]: orthogonal first, then diagonal. */
const OFFSETS = [
   [
      0,
      -1,
   ],
   [
      1,
      0,
   ],
   [
      0,
      1,
   ],
   [
      -1,
      0,
   ],
   [
      1,
      -1,
   ],
   [
      1,
      1,
   ],
   [
      -1,
      1,
   ],
   [
      -1,
      -1,
   ],
];

/**
 * List the set 8-neighbours of a pixel.
 * @param {Uint8Array} skeleton - The skeleton mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} index - The pixel index.
 * @returns {number[]} The indices of the set neighbours, orthogonal ones first.
 */
export function setNeighbours(skeleton, width, height, index) {
   /** @type {number} The pixel column. */
   const x = index % width;
   /** @type {number} The pixel row. */
   const y = (index - x) / width;
   /** @type {number[]} The set neighbours found. */
   const found = [];
   for (const [dx, dy] of OFFSETS) {
      /** @type {number} The neighbour column. */
      const nx = x + dx;
      /** @type {number} The neighbour row. */
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && skeleton[ny * width + nx]) {
         found.push(ny * width + nx);
      }
   }
   return found;
}
