/**
 * Mask helpers for the detector tests. A mask is a Uint8Array of width * height entries, non-zero = set.
 */

/**
 * List the set pixels of a mask.
 * @param {Uint8Array} mask - The mask to read.
 * @param {number} width - The mask width in pixels.
 * @returns {number[][]} The set pixels as [x, y].
 */
export function setPixels(mask, width) {
   /** @type {number[][]} The pixels found. */
   const found = [];
   for (let i = 0; i < mask.length; i++) {
      if (mask[i]) {
         found.push([
            i % width,
            Math.floor(i / width),
         ]);
      }
   }
   return found;
}

/**
 * Whether all set pixels form one 8-connected component.
 * @param {Uint8Array} mask - The mask to read.
 * @param {number} width - The mask width in pixels.
 * @param {number} height - The mask height in pixels.
 * @returns {boolean} True when the set pixels are connected.
 */
export function isConnected(mask, width, height) {
   /** @type {number[][]} The set pixels. */
   const pixels = setPixels(mask, width);
   /** @type {Set<number>} The pixels reached. */
   const seen = new Set([pixels[0][1] * width + pixels[0][0]]);
   /** @type {number[][]} The pixels to expand. */
   const stack = [pixels[0]];
   while (stack.length > 0) {
      /** @type {number[]} The pixel to expand, as [x, y]. */
      const pixel = stack.pop();
      const [x, y] = pixel;
      for (let dy = -1; dy <= 1; dy++) {
         for (let dx = -1; dx <= 1; dx++) {
            /** @type {number} The neighbour index. */
            const n = (y + dy) * width + x + dx;
            if (x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height && mask[n] && !seen.has(n)) {
               seen.add(n);
               stack.push([
                  x + dx,
                  y + dy,
               ]);
            }
         }
      }
   }
   return seen.size === pixels.length;
}
