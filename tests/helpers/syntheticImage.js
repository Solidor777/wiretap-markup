/**
 * @typedef {object} RgbaImage
 * @property {number} width - The width in pixels.
 * @property {number} height - The height in pixels.
 * @property {Uint8ClampedArray} data - The pixels, 4 bytes (red, green, blue, alpha) each, row by row.
 */

/** @type {number} The thickness in pixels of every wall `roomsMap` draws. */
const WALL_THICKNESS = 8;

/** @type {number} Half the wall thickness: how far a wall reaches to each side of its centre line. */
const WALL_HALF = WALL_THICKNESS / 2;

/**
 * Make an opaque gray image.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} [gray] - The gray level of every pixel.
 * @returns {RgbaImage} The new image.
 */
export function blankImage(width, height, gray = 235) {
   /** @type {Uint8ClampedArray} The pixels. */
   const data = new Uint8ClampedArray(width * height * 4);
   for (let index = 0; index < data.length; index += 4) {
      data[index] = gray;
      data[index + 1] = gray;
      data[index + 2] = gray;
      data[index + 3] = 255;
   }
   return {
      width,
      height,
      data,
   };
}

/**
 * Set one pixel to a gray level; a pixel outside the image is ignored.
 * @param {RgbaImage} image - The image to change.
 * @param {number} x - The column.
 * @param {number} y - The row.
 * @param {number} gray - The gray level.
 * @returns {void}
 */
function setGray(image, x, y, gray) {
   if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
      return;
   }
   /** @type {number} The index of the pixel's red byte. */
   const index = (y * image.width + x) * 4;
   image.data[index] = gray;
   image.data[index + 1] = gray;
   image.data[index + 2] = gray;
}

/**
 * Fill an axis-aligned rectangle with a gray level, clipped to the image.
 * @param {RgbaImage} image - The image to change.
 * @param {number} x - The left column.
 * @param {number} y - The top row.
 * @param {number} w - The width in pixels.
 * @param {number} h - The height in pixels.
 * @param {number} [gray] - The gray level.
 * @returns {void}
 */
export function fillRect(image, x, y, w, h, gray = 25) {
   for (let row = y; row < y + h; row++) {
      for (let column = x; column < x + w; column++) {
         setGray(image, column, row, gray);
      }
   }
}

/**
 * Draw a line segment of a given thickness: every pixel whose centre lies within half the thickness of the segment
 * gets the gray level (the distance from a point to a segment, clamped to the segment's ends).
 * @param {RgbaImage} image - The image to change.
 * @param {number} x0 - The start column.
 * @param {number} y0 - The start row.
 * @param {number} x1 - The end column.
 * @param {number} y1 - The end row.
 * @param {number} thickness - The line thickness in pixels.
 * @param {number} [gray] - The gray level.
 * @returns {void}
 */
export function drawThickLine(image, x0, y0, x1, y1, thickness, gray = 25) {
   /** @type {number} The reach of the line to each side. */
   const half = thickness / 2;
   /** @type {number} The segment's x extent. */
   const dx = x1 - x0;
   /** @type {number} The segment's y extent. */
   const dy = y1 - y0;
   /** @type {number} The squared segment length. */
   const lengthSquared = dx * dx + dy * dy;
   for (let y = Math.floor(Math.min(y0, y1) - half); y <= Math.ceil(Math.max(y0, y1) + half); y++) {
      for (let x = Math.floor(Math.min(x0, x1) - half); x <= Math.ceil(Math.max(x0, x1) + half); x++) {
         /** @type {number} The position of the pixel's projection along the segment, clamped to 0..1. */
         const along = lengthSquared === 0
            ? 0
            : Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / lengthSquared));
         if (Math.hypot(x - (x0 + along * dx), y - (y0 + along * dy)) <= half) {
            setGray(image, x, y, gray);
         }
      }
   }
}

/**
 * Add deterministic noise: every pixel moves by the same random amount in its three colour channels, within
 * plus or minus the amplitude. The generator is a linear congruential generator with the Numerical Recipes constants
 * (multiplier 1664525, increment 1013904223, modulus 2^32), so a seed always gives the same image.
 * @param {RgbaImage} image - The image to change.
 * @param {number} amplitude - The largest change in gray levels.
 * @param {number} seed - The generator seed.
 * @returns {void}
 */
export function addNoise(image, amplitude, seed) {
   /** @type {number} The generator state, an unsigned 32-bit integer. */
   let state = seed >>> 0;
   for (let index = 0; index < image.data.length; index += 4) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      /** @type {number} The change of this pixel. */
      const delta = Math.round(((state / 4294967296) * 2 - 1) * amplitude);
      image.data[index] += delta;
      image.data[index + 1] += delta;
      image.data[index + 2] += delta;
   }
}

/**
 * Draw the standard test map: 1000 x 800, floor gray 235, ink gray 25, walls 8 px thick centred on their lines.
 * Outer walls on x = 100, x = 900, y = 100 and y = 700; a 12 px gap in the top wall at x 300-312 and a 120 px gap in
 * the bottom wall at x 600-720; an inner wall on x = 500 from y = 100 to 700 with a 40 px gap at y 380-420; a
 * diagonal wall from (560, 640) to (700, 500); a filled 30 x 30 square at (250, 250). A gap covers the first
 * coordinate and stops short of the second.
 * @returns {RgbaImage} The finished map image.
 */
export function roomsMap() {
   /** @type {RgbaImage} The map being drawn. */
   const map = blankImage(1000, 800);
   fillRect(map, 100 - WALL_HALF, 100 - WALL_HALF, 300 - 100 + WALL_HALF, WALL_THICKNESS);
   fillRect(map, 312, 100 - WALL_HALF, 900 + WALL_HALF - 312, WALL_THICKNESS);
   fillRect(map, 100 - WALL_HALF, 700 - WALL_HALF, 600 - 100 + WALL_HALF, WALL_THICKNESS);
   fillRect(map, 720, 700 - WALL_HALF, 900 + WALL_HALF - 720, WALL_THICKNESS);
   fillRect(map, 100 - WALL_HALF, 100 - WALL_HALF, WALL_THICKNESS, 700 - 100 + WALL_THICKNESS);
   fillRect(map, 900 - WALL_HALF, 100 - WALL_HALF, WALL_THICKNESS, 700 - 100 + WALL_THICKNESS);
   fillRect(map, 500 - WALL_HALF, 100, WALL_THICKNESS, 380 - 100);
   fillRect(map, 500 - WALL_HALF, 420, WALL_THICKNESS, 700 - 420);
   drawThickLine(map, 560, 640, 700, 500, WALL_THICKNESS);
   fillRect(map, 250, 250, 30, 30);
   return map;
}
