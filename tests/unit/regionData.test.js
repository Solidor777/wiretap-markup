import { describe, it, expect } from 'vitest';
import { LINK_ACTIONS, linksToRegionData } from '~/commit/regionData.js';

describe('linksToRegionData', () => {
   it('builds one region per link: name, polygon shape, levels, one changeLevel behaviour, flag', () => {
      expect(linksToRegionData([
         {
            id: 'k1',
            points: [
               0,
               0,
               100,
               0,
               100,
               100,
            ],
            levels: [
               'L1',
               'L2',
            ],
            kind: 'stairs',
         },
      ], { levelId: 'L1' })).toEqual([
         {
            name: 'Stairs k1',
            shapes: [
               {
                  type: 'polygon',
                  points: [
                     0,
                     0,
                     100,
                     0,
                     100,
                     100,
                  ],
                  hole: false,
               },
            ],
            levels: [
               'L1',
               'L2',
            ],
            behaviors: [
               {
                  type: 'changeLevel',
                  system: { movementActions: ['walk'] },
               },
            ],
            flags: {
               'wiretap-markup': {
                  home: 'L1',
                  link: 'k1',
               },
            },
         },
      ]);
   });

   it('a ladder climbs', () => {
      /** @type {object[]} The region data of one ladder drawn on level L2. */
      const regions = linksToRegionData([
         {
            id: 'k2',
            points: [
               10,
               10,
               60,
               10,
               60,
               60,
               10,
               60,
            ],
            levels: [
               'L2',
               'L3',
            ],
            kind: 'ladder',
         },
      ], { levelId: 'L2' });
      expect(regions).toHaveLength(1);
      expect(regions[0].name).toBe('Ladder k2');
      expect(regions[0].behaviors).toEqual([
         {
            type: 'changeLevel',
            system: { movementActions: ['climb'] },
         },
      ]);
      expect(regions[0].levels).toEqual([
         'L2',
         'L3',
      ]);
      expect(regions[0].flags).toEqual({
         'wiretap-markup': {
            home: 'L2',
            link: 'k2',
         },
      });
   });

   it('LINK_ACTIONS maps stairs to walk and ladder to climb', () => {
      expect(LINK_ACTIONS).toEqual({
         stairs: 'walk',
         ladder: 'climb',
      });
   });
});
