import { describe, it, expect } from 'vitest';
import { latticeLines, latticeStep, planView, viewRegion } from '~/view/plan.js';

/** @type {object} A padded scene: a 1000 x 800 rectangle at (250, 200) on a 1500 x 1200 canvas. */
const target = {
   rect: {
      x: 250,
      y: 200,
      width: 1000,
      height: 800,
   },
   canvasSize: {
      width: 1500,
      height: 1200,
   },
   gridSize: 50,
};

describe('viewRegion', () => {
   it('the whole area is the scene rectangle', () => {
      expect(viewRegion(target, {})).toEqual({
         x: 250,
         y: 200,
         width: 1000,
         height: 800,
      });
   });

   it('a quarter reaches one space past the middle', () => {
      expect(viewRegion(target, { area: 'se' })).toEqual({
         x: 700,
         y: 550,
         width: 550,
         height: 450,
      });
      expect(viewRegion(target, { area: 'nw' })).toEqual({
         x: 250,
         y: 200,
         width: 550,
         height: 450,
      });
   });

   it('a region is clipped to the canvas and an empty one is refused', () => {
      expect(viewRegion(target, { region: [
         -100,
         1000,
         300,
         500,
      ] })).toEqual({
         x: 0,
         y: 1000,
         width: 200,
         height: 200,
      });
      expect(() => viewRegion(target, { region: [
         1600,
         0,
         100,
         100,
      ] })).toThrow(/^REGION_INVALID/);
   });

   it('area and region together are refused', () => {
      expect(() => viewRegion(target, {
         area: 'ne',
         region: [
            0,
            0,
            10,
            10,
         ],
      })).toThrow(/^ARGS_CONFLICT/);
   });
});

describe('planView', () => {
   it('fits the longest side with margins into 1280 px and never enlarges', () => {
      expect(planView({
         x: 0,
         y: 0,
         width: 4000,
         height: 2000,
      })).toMatchObject({
         imageWidth: 1280,
         mapWidth: 1236,
      });
      expect(planView({
         x: 0,
         y: 0,
         width: 300,
         height: 200,
      })).toMatchObject({
         scale: 1,
         imageWidth: 344,
         imageHeight: 220,
      });
   });

   it('scales by the factor', () => {
      expect(planView({
         x: 0,
         y: 0,
         width: 300,
         height: 200,
      }, 0.5)).toMatchObject({
         scale: 0.5,
         mapWidth: 150,
      });
   });
});

describe('lattice', () => {
   it('latticeStep picks the smallest listed step at least a twelfth of the longest side', () => {
      expect([
         latticeStep({
            width: 1000,
            height: 800,
         }),
         latticeStep({
            width: 3500,
            height: 3500,
         }),
      ]).toEqual([
         100,
         500,
      ]);
   });

   it('latticeLines lists the multiples of the step inside the span', () => {
      expect(latticeLines(250, 1000, 100)).toEqual([
         300,
         400,
         500,
         600,
         700,
         800,
         900,
         1000,
         1100,
         1200,
      ]);
      expect(latticeLines(0, 200, 100)).toEqual([
         0,
         100,
         200,
      ]);
   });
});

describe('viewRegion rounding', () => {
   it('refuses a region that rounds to no width or no height', () => {
      expect(() => viewRegion(target, { region: [
         300.6,
         300,
         0.4,
         100,
      ] })).toThrow(/^REGION_INVALID/);
      expect(() => viewRegion(target, { region: [
         300,
         300.6,
         100,
         0.4,
      ] })).toThrow(/^REGION_INVALID/);
   });
});
