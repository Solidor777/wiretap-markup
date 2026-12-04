import { describe, it, expect } from 'vitest';
import { MAX_CELLS, blockSegment, cellAt, components, createRaster } from '~/check/raster.js';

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
});
