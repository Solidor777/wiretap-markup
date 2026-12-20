import { describe, it, expect } from 'vitest';
import { MAX_CELLS, blockSegment, cellAt, components, createRaster } from '~/check/raster.js';

/**
 * Make a seeded pseudo-random number generator. Algorithm: mulberry32 (Tommy Ettinger, public domain), a 32-bit
 * state advanced by a fixed odd step and mixed by two multiply-xorshift rounds.
 * @param {number} seed - The starting state.
 * @returns {() => number} A function that returns the next number in [0, 1).
 */
function mulberry32(seed) {
   /** @type {number} The generator state. */
   let t = seed >>> 0;
   return () => {
      t = (t + 0x6D2B79F5) >>> 0;
      /** @type {number} The mixed value. */
      let r = Math.imul(t ^ (t >>> 15), t | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
   };
}

/**
 * Label the 4-connected components of a raster's open cells by breadth-first search, starting a component at each
 * unlabelled open cell in index order.
 * @param {import('~/check/raster.js').Raster} raster - The raster whose unblocked cells are labelled.
 * @returns {{ labels: Int32Array, sizes: number[], touchesBorder: boolean[] }} The labels (-1 for a blocked cell),
 * the cell count and the border contact of each component.
 */
function referenceComponents(raster) {
   /** @type {Int32Array} The label per cell; -1 for blocked, -2 while not yet visited. */
   const labels = new Int32Array(raster.blocked.length).map((_, i) => (raster.blocked[i] === 1 ? -1 : -2));
   /** @type {number[]} The cell count per component. */
   const sizes = [];
   /** @type {boolean[]} Whether each component holds a cell of the outer ring. */
   const touchesBorder = [];
   for (let start = 0; start < labels.length; start += 1) {
      if (labels[start] !== -2) {
         continue;
      }
      /** @type {number} The new component's label. */
      const label = sizes.length;
      /** @type {number[]} The search queue. */
      const queue = [start];
      labels[start] = label;
      /** @type {boolean} Whether a border cell was seen. */
      let border = false;
      for (let head = 0; head < queue.length; head += 1) {
         /** @type {number} The column of the cell being expanded. */
         const column = queue[head] % raster.columns;
         /** @type {number} The row of the cell being expanded. */
         const row = Math.floor(queue[head] / raster.columns);
         if (column === 0 || row === 0 || column === raster.columns - 1 || row === raster.rows - 1) {
            border = true;
         }
         for (const [nc, nr] of [
            [
               column - 1,
               row,
            ],
            [
               column + 1,
               row,
            ],
            [
               column,
               row - 1,
            ],
            [
               column,
               row + 1,
            ],
         ]) {
            if (nc < 0 || nr < 0 || nc >= raster.columns || nr >= raster.rows) {
               continue;
            }
            /** @type {number} The neighbour's index. */
            const index = nr * raster.columns + nc;
            if (labels[index] === -2) {
               labels[index] = label;
               queue.push(index);
            }
         }
      }
      sizes.push(queue.length);
      touchesBorder.push(border);
   }
   return {
      labels,
      sizes,
      touchesBorder,
   };
}

describe('raster', () => {
   it('sizes the cell at a quarter space, at least 4 px', () => {
      expect(createRaster({
         x: 0,
         y: 0,
         width: 1000,
         height: 1000,
      }, 50).cell).toBe(13);
      expect(createRaster({
         x: 0,
         y: 0,
         width: 100,
         height: 100,
      }, 8).cell).toBe(4);
   });

   it('createRaster doubles the cell until it fits MAX_CELLS', () => {
      /** @type {import('~/check/raster.js').Raster} A raster over a very large rectangle. */
      const raster = createRaster({
         x: 0,
         y: 0,
         width: 20000,
         height: 20000,
      }, 50);
      expect(raster.cell).toBe(26);
      expect(raster.columns * raster.rows).toBeLessThanOrEqual(MAX_CELLS);
      expect(raster.blocked.length).toBe(raster.columns * raster.rows);
   });

   it('finds the cell of a point, or -1 outside', () => {
      /** @type {import('~/check/raster.js').Raster} A raster with 10 px cells at the origin (100, 100). */
      const raster = createRaster({
         x: 100,
         y: 100,
         width: 100,
         height: 100,
      }, 40);
      expect(cellAt(raster, 100, 100)).toBe(0);
      expect(cellAt(raster, 115, 100)).toBe(1);
      expect(cellAt(raster, 200, 200)).toBe(raster.rows * raster.columns - 1);
      expect(cellAt(raster, 99, 150)).toBe(-1);
      expect(cellAt(raster, 150, 211)).toBe(-1);
   });

   it('blockSegment blocks a diagonal so a 4-connected fill cannot cross it', () => {
      /** @type {import('~/check/raster.js').Raster} A square raster. */
      const raster = createRaster({
         x: 0,
         y: 0,
         width: 200,
         height: 200,
      }, 40);
      blockSegment(raster, 0, 0, 200, 200);
      /** @type {{ labels: Int32Array, sizes: number[], touchesBorder: boolean[] }} The components. */
      const found = components(raster);
      expect(found.sizes).toHaveLength(2);
      expect(found.labels[cellAt(raster, 150, 20)]).not.toBe(found.labels[cellAt(raster, 20, 150)]);
   });

   it('labels components with sizes and border contact', () => {
      /** @type {import('~/check/raster.js').Raster} A raster with one closed box inside. */
      const raster = createRaster({
         x: 0,
         y: 0,
         width: 200,
         height: 200,
      }, 40);
      blockSegment(raster, 50, 50, 150, 50);
      blockSegment(raster, 150, 50, 150, 150);
      blockSegment(raster, 150, 150, 50, 150);
      blockSegment(raster, 50, 150, 50, 50);
      /** @type {{ labels: Int32Array, sizes: number[], touchesBorder: boolean[] }} The components. */
      const found = components(raster);
      /** @type {number} The component inside the box. */
      const inner = found.labels[cellAt(raster, 100, 100)];
      /** @type {number} The component outside the box. */
      const outer = found.labels[cellAt(raster, 10, 10)];
      expect(found.touchesBorder[inner]).toBe(false);
      expect(found.touchesBorder[outer]).toBe(true);
      expect(found.sizes[inner]).toBeLessThan(found.sizes[outer]);
      expect(found.labels[cellAt(raster, 50, 50)]).toBe(-1);
   });

   it('skips cells outside the raster without distorting the line', () => {
      /** @type {import('~/check/raster.js').Raster} A 100 by 100 raster with 40 px cells. */
      const raster = createRaster({
         x: 0,
         y: 0,
         width: 100,
         height: 100,
      }, 40);
      blockSegment(raster, -500, 50, 600, 50);
      expect(raster.blocked[cellAt(raster, 0, 50)]).toBe(1);
      expect(raster.blocked[cellAt(raster, 100, 50)]).toBe(1);
      expect(raster.blocked[cellAt(raster, 50, 20)]).toBe(0);
   });

   it('components equals a plain reference flood fill on a seeded random raster', () => {
      const raster = createRaster({
         x: 0,
         y: 0,
         width: 390,
         height: 290,
      }, 40);
      expect(raster.columns).toBe(40);
      expect(raster.rows).toBe(30);
      const random = mulberry32(7);
      for (let i = 0; i < raster.blocked.length; i += 1) {
         raster.blocked[i] = random() < 0.35 ? 1 : 0;
      }
      const result = components(raster);
      const reference = referenceComponents(raster);
      expect(result.labels).toEqual(reference.labels);
      expect(result.sizes).toEqual(reference.sizes);
      expect(result.touchesBorder).toEqual(reference.touchesBorder);
   });
});
