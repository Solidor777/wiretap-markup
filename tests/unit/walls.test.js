import { describe, it, expect } from 'vitest';
import { KIND_COLORS, wallKind, wallsOnLevel } from '~/view/walls.js';

describe('wallKind', () => {
   it.each([
      [
         {
            move: 20,
            sight: 20,
            light: 20,
            door: 0,
         },
         'wall',
      ],
      [
         {
            move: 20,
            sight: 0,
            light: 0,
            door: 0,
         },
         'fence',
      ],
      [
         {
            move: 0,
            sight: 20,
            light: 20,
            door: 0,
         },
         'curtain',
      ],
      [
         {
            move: 20,
            sight: 20,
            light: 20,
            door: 1,
         },
         'door',
      ],
      [
         {
            move: 20,
            sight: 20,
            light: 20,
            door: 2,
         },
         'secret',
      ],
      [
         {
            move: 20,
            sight: 30,
            light: 30,
            door: 0,
         },
         'window',
      ],
      [
         {
            move: 0,
            sight: 30,
            light: 30,
            door: 0,
         },
         'window',
      ],
      [
         {
            move: 20,
            sight: 0,
            light: 20,
            door: 0,
         },
         'wall',
      ],
   ])('reads %j as %s', (wall, kind) => {
      expect(wallKind(wall)).toBe(kind);
   });

   it('a door beats a window sight value', () => {
      expect(wallKind({
         move: 20,
         sight: 30,
         light: 30,
         door: 1,
      })).toBe('door');
   });
});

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
