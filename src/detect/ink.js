/**
 * Ink detection: which pixels of a map image are wall ink. Pure functions over pixel buffers; no DOM.
 * A mask is a Uint8Array of width * height entries, 1 = set.
 */

/** @type {number} The default ratio of a pixel's luminance to its local mean at or below which it counts as ink. */
const DEFAULT_RATIO = 0.72;

/** @type {number} The default luminance at or above which a pixel is never ink. */
const DEFAULT_MAX_LUMA = 200;

/** @type {number} The alpha below which a pixel is transparent and reads as the brightest level. */
const OPAQUE_ALPHA = 128;

/**
 * Convert RGBA pixels to luminance with the ITU-R BT.601 weights in integers. A pixel with alpha below 128 reads as
 * 255, so transparency counts as floor.
 * @param {Uint8ClampedArray} rgba - The pixels, 4 bytes each, row by row.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @returns {Uint8Array} The luminance of each pixel, width * height entries.
 */
export function luminance(rgba, width, height) {
   /** @type {Uint8Array} The luminance values. */
   const gray = new Uint8Array(width * height);
   for (let index = 0; index < gray.length; index++) {
      /** @type {number} The index of the pixel's red byte. */
      const source = index * 4;
      if (rgba[source + 3] < OPAQUE_ALPHA) {
         gray[index] = 255;
      } else {
         gray[index] = (77 * rgba[source] + 150 * rgba[source + 1] + 29 * rgba[source + 2] + 128) >> 8;
      }
   }
   return gray;
}

/**
 * Build a summed-area table. Entry (y + 1) * (width + 1) + (x + 1) holds the sum of every pixel at or before column x
 * and row y; the first row and column are zero. Source: Crow 1984, "Summed-Area Tables for Texture Mapping".
 * @param {Uint8Array} gray - The luminance of each pixel.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @returns {Float64Array} The table, (width + 1) * (height + 1) entries.
 */
export function integralImage(gray, width, height) {
   /** @type {number} The table's row length. */
   const stride = width + 1;
   /** @type {Float64Array} The summed-area sums, one extra row and column of zeros. */
   const table = new Float64Array(stride * (height + 1));
   for (let y = 0; y < height; y++) {
      /** @type {number} The running sum of the current row. */
      let rowSum = 0;
      for (let x = 0; x < width; x++) {
         rowSum += gray[y * width + x];
         table[(y + 1) * stride + x + 1] = table[y * stride + x + 1] + rowSum;
      }
   }
   return table;
}

/**
 * Mark ink pixels with an adaptive threshold: a pixel is ink when its luminance is at most `ratio` times the mean of
 * the square box centred on it (clipped at the image edges) and below `maxLuma`. The box is `2 * floor(window / 2) + 1`
 * pixels a side, so an even `window` gives the next odd size. The box means come from a summed-area table. Source:
 * Bradley and Roth 2007, "Adaptive Thresholding Using the Integral Image".
 * @param {Uint8Array} gray - The luminance of each pixel.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {{window: number, ratio?: number, maxLuma?: number}} options - The nominal box side in pixels, the ratio to
 * the local mean (default 0.72) and the luminance bound (default 200).
 * @returns {Uint8Array} A mask with 1 where the pixel is ink.
 */
export function inkMask(gray, width, height, options) {
   /** @type {number} The ratio to the local mean. */
   const ratio = options.ratio ?? DEFAULT_RATIO;
   /** @type {number} The luminance bound. */
   const maxLuma = options.maxLuma ?? DEFAULT_MAX_LUMA;
   /** @type {number} The box reach to each side of the centre. */
   const half = Math.floor(options.window / 2);
   /** @type {number} The table's row length. */
   const stride = width + 1;
   /** @type {Float64Array} The summed-area table. */
   const table = integralImage(gray, width, height);
   /** @type {Uint8Array} The ink mask. */
   const mask = new Uint8Array(width * height);
   for (let y = 0; y < height; y++) {
      /** @type {number} The box's first row. */
      const y0 = Math.max(0, y - half);
      /** @type {number} The box's row after the last. */
      const y1 = Math.min(height, y + half + 1);
      for (let x = 0; x < width; x++) {
         /** @type {number} The luminance of this pixel. */
         const value = gray[y * width + x];
         if (value >= maxLuma) {
            continue;
         }
         /** @type {number} The box's first column. */
         const x0 = Math.max(0, x - half);
         /** @type {number} The box's column after the last. */
         const x1 = Math.min(width, x + half + 1);
         /** @type {number} The sum of the box. */
         const sum = table[y1 * stride + x1] - table[y0 * stride + x1] - table[y1 * stride + x0]
            + table[y0 * stride + x0];
         /** @type {number} The mean of the box. */
         const mean = sum / ((x1 - x0) * (y1 - y0));
         if (value <= ratio * mean) {
            mask[y * width + x] = 1;
         }
      }
   }
   return mask;
}
