import { describe, it, expect } from 'vitest';
import { KIND_COLORS, wallsOnLevel } from '~/view/walls.js';

describe('KIND_COLORS', () => {
   it('colours every run and opening kind', () => {
      expect(KIND_COLORS).toMatchObject({
         wall: '#ff3030',
         fence: '#ffd000',
         curtain: '#00c8ff',
         door: '#30d030',
         secret: '#b040ff',
         window: '#3070ff',
         gap: '#c0c0c0',
         unknown: '#ff40ff',
      });
   });

   it('KIND_COLORS has a link colour unlike every other kind', () => {
      expect(KIND_COLORS.link).toMatch(/^#[0-9a-f]{6}$/);
      /** @type {string[]} The colours of every kind but link. */
      const others = Object.entries(KIND_COLORS).filter(([kind]) => kind !== 'link').map(([, color]) => color);
      expect(others).toHaveLength(8);
      expect(others).not.toContain(KIND_COLORS.link);
   });
});

describe('wallsOnLevel', () => {
   it('keeps walls with no level and walls that hold the level', () => {
      /** @type {object[]} Walls with no level, level L1 and level L2. */
      const walls = [
         {
            id: 'a',
            levels: new Set(),
         },
         {
            id: 'b',
            levels: new Set(['L1']),
         },
         {
            id: 'c',
            levels: new Set(['L2']),
         },
      ];
      expect(wallsOnLevel({ walls }, 'L1').map((wall) => wall.id)).toEqual([
         'a',
         'b',
      ]);
   });
});
