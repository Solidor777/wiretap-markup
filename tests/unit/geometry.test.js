import { describe, it, expect } from 'vitest';
import { pointAtOffset, polylineLength, projectOnPolyline, slicePolyline } from '~/draft/geometry.js';

describe('geometry', () => {
   it('polylineLength sums the segment lengths', () => {
      expect(polylineLength([
         0,
         0,
         100,
         0,
         100,
         100,
      ])).toBe(200);
      expect(polylineLength([
         5,
         5,
      ])).toBe(0);
   });

   it('projectOnPolyline gives the arc-length offset on an L-shaped polyline', () => {
      expect(projectOnPolyline([
         0,
         0,
         100,
         0,
         100,
         100,
      ], 110, 50)).toEqual({
         offset: 150,
         distance: 10,
         x: 100,
         y: 50,
      });
   });

   it('projectOnPolyline clamps to the ends', () => {
      expect(projectOnPolyline([
         0,
         0,
         100,
         0,
      ], -30, 40)).toEqual({
         offset: 0,
         distance: 50,
         x: 0,
         y: 0,
      });
   });

   it('pointAtOffset walks across a bend and clamps to the length', () => {
      expect(pointAtOffset([
         0,
         0,
         100,
         0,
         100,
         100,
      ], 150)).toEqual({
         x: 100,
         y: 50,
      });
      expect(pointAtOffset([
         0,
         0,
         100,
         0,
         100,
         100,
      ], 999)).toEqual({
         x: 100,
         y: 100,
      });
      expect(pointAtOffset([
         0,
         0,
         100,
         0,
         100,
         100,
      ], -5)).toEqual({
         x: 0,
         y: 0,
      });
   });

   it('slicePolyline cuts across a bend', () => {
      expect(slicePolyline([
         0,
         0,
         100,
         0,
         100,
         100,
      ], 50, 150)).toEqual([
         50,
         0,
         100,
         0,
         100,
         50,
      ]);
   });

   it('slicePolyline within one segment gives two points', () => {
      expect(slicePolyline([
         0,
         0,
         100,
         0,
      ], 20, 60)).toEqual([
         20,
         0,
         60,
         0,
      ]);
   });
});
