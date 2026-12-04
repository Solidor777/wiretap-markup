/**
 * Binary morphology on masks (Uint8Array of width * height entries, 1 = set). Dilation counts pixels outside the
 * image as unset; erosion does too unless its caller asks otherwise. Square structuring element of side 2r + 1,
 * applied separably: rows then columns (Serra 1982, "Image Analysis and Mathematical Morphology"). The prefix-sum
 * form of erode and dilate and the component removal adapt scripts/detect-core.js of the FAW project (MIT); the
 * notice is in NOTICE.md.
 */

/** @type {number[][]} The eight neighbour offsets of a pixel, as [dx, dy]. */
const NEIGHBOURS = [
   [
      -1,
      -1,
   ],
   [
      0,
      -1,
   ],
   [
      1,
      -1,
   ],
   [
      -1,
      0,
   ],
   [
      1,
      0,
   ],
   [
      -1,
      1,
   ],
   [
      0,
      1,
   ],
   [
      1,
      1,
   ],
];

/**
 * Run a one-dimensional window test along every row and then every column. The test gets the prefix sums of a line,
 * the window's first and last index (unclipped) and the line length, and returns 1 or 0.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} radius - The window reach to each side.
 * @param {(sums: Int32Array, first: number, last: number, length: number) => number} test - The window test.
 * @returns {Uint8Array} The new mask.
 */
function separable(mask, width, height, radius, test) {
   /** @type {Uint8Array} The result of the row pass. */
   const rows = new Uint8Array(width * height);
   /** @type {Int32Array} The prefix sums of the current line. */
   const sums = new Int32Array(Math.max(width, height) + 1);
   for (let y = 0; y < height; y++) {
      /** @type {number} The index of the row's first pixel. */
      const base = y * width;
      for (let x = 0; x < width; x++) {
         sums[x + 1] = sums[x] + mask[base + x];
      }
      for (let x = 0; x < width; x++) {
         rows[base + x] = test(sums, x - radius, x + radius, width);
      }
   }
   /** @type {Uint8Array} The result of the column pass. */
   const out = new Uint8Array(width * height);
   for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
         sums[y + 1] = sums[y] + rows[y * width + x];
      }
      for (let y = 0; y < height; y++) {
         out[y * width + x] = test(sums, y - radius, y + radius, height);
      }
   }
   return out;
}

/**
 * Grow every set region by `radius` pixels in each direction.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} radius - The structuring element reach; 0 or less returns a copy.
 * @returns {Uint8Array} The dilated mask.
 */
export function dilate(mask, width, height, radius) {
   if (radius <= 0) {
      return Uint8Array.from(mask);
   }
   return separable(mask, width, height, radius, (sums, first, last, length) => {
      return sums[Math.min(length - 1, last) + 1] - sums[Math.max(0, first)] > 0 ? 1 : 0;
   });
}

/**
 * Shrink every set region by `radius` pixels in each direction. A pixel survives only when its whole window is set.
 * The part of the window outside the image counts as unset, or as set when `outsideSet` is true.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} radius - The structuring element reach; 0 or less returns a copy.
 * @param {boolean} [outsideSet] - Whether pixels outside the image count as set; false by default.
 * @returns {Uint8Array} The eroded mask.
 */
export function erode(mask, width, height, radius, outsideSet = false) {
   if (radius <= 0) {
      return Uint8Array.from(mask);
   }
   return separable(mask, width, height, radius, (sums, first, last, length) => {
      if (!outsideSet && (first < 0 || last >= length)) {
         return 0;
      }
      /** @type {number} The first window index inside the line. */
      const from = Math.max(0, first);
      /** @type {number} The last window index inside the line. */
      const to = Math.min(length - 1, last);
      return sums[to + 1] - sums[from] === to - from + 1 ? 1 : 0;
   });
}

/**
 * Close a mask (dilate, then erode): fills holes and gaps narrower than the element. The erosion counts the pixels
 * outside the image as set, so ink that reaches an image edge keeps its last pixels.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} radius - The structuring element reach.
 * @returns {Uint8Array} The closed mask.
 */
export function closeMask(mask, width, height, radius) {
   return erode(dilate(mask, width, height, radius), width, height, radius, true);
}

/**
 * Open a mask (erode, then dilate): removes specks and strokes narrower than the element.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} radius - The structuring element reach.
 * @returns {Uint8Array} The opened mask.
 */
export function openMask(mask, width, height, radius) {
   return dilate(erode(mask, width, height, radius), width, height, radius);
}

/**
 * Remove every 8-connected component with fewer than `minArea` pixels.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} minArea - The smallest component area kept, in pixels.
 * @returns {Uint8Array} The new mask.
 */
export function removeSmallComponents(mask, width, height, minArea) {
   /** @type {Uint8Array} The result. */
   const out = Uint8Array.from(mask);
   /** @type {Uint8Array} Whether a pixel has been visited. */
   const seen = new Uint8Array(width * height);
   for (let start = 0; start < out.length; start++) {
      if (!out[start] || seen[start]) {
         continue;
      }
      /** @type {number[]} The pixels still to expand. */
      const stack = [start];
      /** @type {number[]} Every pixel of this component. */
      const members = [start];
      seen[start] = 1;
      while (stack.length > 0) {
         /** @type {number} The pixel being expanded. */
         const pixel = stack.pop();
         /** @type {number} Its column. */
         const px = pixel % width;
         /** @type {number} Its row. */
         const py = (pixel - px) / width;
         for (const [dx, dy] of NEIGHBOURS) {
            /** @type {number} The neighbour's column. */
            const nx = px + dx;
            /** @type {number} The neighbour's row. */
            const ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
               continue;
            }
            /** @type {number} The neighbour's index. */
            const neighbour = ny * width + nx;
            if (out[neighbour] && !seen[neighbour]) {
               seen[neighbour] = 1;
               stack.push(neighbour);
               members.push(neighbour);
            }
         }
      }
      if (members.length < minArea) {
         for (const member of members) {
            out[member] = 0;
         }
      }
   }
   return out;
}

/**
 * Unset every pixel within `margin` pixels of an image edge.
 * @param {Uint8Array} mask - The input mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} margin - The border width in pixels.
 * @returns {Uint8Array} The new mask.
 */
export function clearBorder(mask, width, height, margin) {
   /** @type {Uint8Array} The result. */
   const out = Uint8Array.from(mask);
   for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
         if (x < margin || y < margin || x >= width - margin || y >= height - margin) {
            out[y * width + x] = 0;
         }
      }
   }
   return out;
}
