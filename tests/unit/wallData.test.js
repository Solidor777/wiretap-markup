import { describe, it, expect } from 'vitest';
import { commitBlockers, outsideDirection, runsToWallData, wallLevels, windowSpaces } from '~/commit/wallData.js';

/** @type {object} The options of a clear-window scene with 5-unit spaces of 50 px. */
const options = {
   levelId: 'L1',
   gridSize: 50,
   distance: 5,
   windowStyle: 'clear',
};

/**
 * Build a straight wall run with the given openings.
 * @param {object[]} openings - The openings the run carries.
 * @param {string} [kind] - The run kind, wall by default.
 * @returns {object} A run along the x axis from 0 to 300.
 */
function straightRun(openings, kind = 'wall') {
   return {
      id: 'r1',
      kind,
      points: [
         0,
         0,
         300,
         0,
      ],
      openings,
   };
}

/**
 * Read the fields a table row checks.
 * @param {object} wall - The wall data.
 * @returns {number[]} The move, sight, light, sound, door and dir values.
 */
function fieldsOf(wall) {
   return [
      wall.move,
      wall.sight,
      wall.light,
      wall.sound,
      wall.door,
      wall.dir,
   ];
}

describe('runsToWallData', () => {
   it('marks every wall with the source when one is given', () => {
      /** @type {object[]} The walls of a run with a door, marked as auto. */
      const walls = runsToWallData([
         {
            id: 'r1',
            kind: 'wall',
            points: [
               0,
               0,
               100,
               0,
            ],
            openings: [
               {
                  id: 'o1',
                  from: 40,
                  to: 60,
                  kind: 'door',
               },
            ],
         },
      ], {
         ...options,
         source: 'auto',
      });
      expect(walls.map((wall) => wall.flags['wiretap-markup'])).toEqual([
         {
            source: 'auto',
            run: 'r1',
         },
         {
            source: 'auto',
            run: 'r1',
            opening: 'o1',
         },
         {
            source: 'auto',
            run: 'r1',
         },
      ]);
   });

   it('a wall run with a door becomes wall, door, wall pieces with the module flag', () => {
      /** @type {object} The run with one door. */
      const run = straightRun([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'door',
      }]);
      /** @type {object[]} The wall data the run becomes, written as map_commit writes it. */
      const walls = runsToWallData([run], {
         ...options,
         home: 'L1',
      });
      expect(walls.map((w) => [
         w.c,
         w.door,
         w.move,
         w.sight,
      ])).toEqual([
         [
            [
               0,
               0,
               100,
               0,
            ],
            0,
            20,
            20,
         ],
         [
            [
               100,
               0,
               140,
               0,
            ],
            1,
            20,
            20,
         ],
         [
            [
               140,
               0,
               300,
               0,
            ],
            0,
            20,
            20,
         ],
      ]);
      expect(walls[0].flags).toEqual({ 'wiretap-markup': {
         home: 'L1',
         run: 'r1',
      } });
      expect(walls[1].flags).toEqual({ 'wiretap-markup': {
         home: 'L1',
         run: 'r1',
         opening: 'o1',
      } });
      expect(walls.every((w) => w.levels.length === 1 && w.levels[0] === 'L1')).toBe(true);
   });

   it('a gap writes no wall and a bent run splits at its bend', () => {
      /** @type {object} A bent run: 100 px right, then 100 px down, with a gap on the first leg. */
      const run = {
         id: 'r2',
         kind: 'wall',
         points: [
            0,
            0,
            100,
            0,
            100,
            100,
         ],
         openings: [
            {
               id: 'o1',
               from: 20,
               to: 40,
               kind: 'gap',
            },
         ],
      };
      /** @type {object[]} The wall data the run becomes. */
      const walls = runsToWallData([run], options);
      expect(walls.map((w) => w.c)).toEqual([
         [
            0,
            0,
            20,
            0,
         ],
         [
            40,
            0,
            100,
            0,
         ],
         [
            100,
            0,
            100,
            100,
         ],
      ]);
   });

   it('drops a piece whose rounded ends are equal', () => {
      /** @type {object[]} The walls of a sub-pixel run. */
      const walls = runsToWallData([{
         id: 'r1',
         kind: 'wall',
         points: [
            10,
            10,
            10,
            10,
         ],
         openings: [],
      }], options);
      expect(walls).toEqual([]);
   });

   it('fence and curtain runs and a gate take their table fields', () => {
      /** @type {object} A fence run with a gate. */
      const fence = straightRun([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'door',
      }], 'fence');
      /** @type {object[]} The wall data of the fence run. */
      const fenceWalls = runsToWallData([fence], options);
      expect(fenceWalls.map(fieldsOf)).toEqual([
         [
            20,
            0,
            0,
            0,
            0,
            0,
         ],
         [
            20,
            0,
            0,
            0,
            1,
            0,
         ],
         [
            20,
            0,
            0,
            0,
            0,
            0,
         ],
      ]);
      /** @type {object[]} The wall data of the curtain run. */
      const curtainWalls = runsToWallData([straightRun([], 'curtain')], options);
      expect(curtainWalls.map(fieldsOf)).toEqual([[
         0,
         20,
         20,
         0,
         0,
         0,
      ]]);
      /** @type {object[]} A secret door on a wall. */
      const secret = runsToWallData([straightRun([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'secret',
      }])], options);
      expect(fieldsOf(secret[1])).toEqual([
         20,
         20,
         20,
         20,
         2,
         0,
      ]);
   });

   it('a clear window is a movement-only wall', () => {
      /** @type {object[]} The wall data the run becomes. */
      const walls = runsToWallData([straightRun([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'window',
      }])], options);
      expect(fieldsOf(walls[1])).toEqual([
         20,
         0,
         0,
         0,
         0,
         0,
      ]);
      expect(walls[1].threshold).toBeUndefined();
   });

   it('a close-up window with an inside point becomes a movement wall and a one-sided sight wall', () => {
      /** @type {object} A close-up window with its inside below the run. */
      const opening = {
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'window',
         style: 'closeup',
         inside: [
            120,
            50,
         ],
      };
      /** @type {object[]} The wall data the run becomes, written as map_commit writes it. */
      const walls = runsToWallData([straightRun([opening])], {
         ...options,
         home: 'L1',
      });
      expect(walls).toHaveLength(4);
      expect(fieldsOf(walls[1])).toEqual([
         20,
         0,
         0,
         0,
         0,
         0,
      ]);
      expect(walls[1].c).toEqual([
         100,
         0,
         140,
         0,
      ]);
      expect(walls[2].c).toEqual([
         100,
         0,
         140,
         0,
      ]);
      /** @type {number | null} The direction the formula gives for an inside point below the wall. */
      const dir = outsideDirection({
         x: 100,
         y: 0,
      }, {
         x: 140,
         y: 0,
      }, {
         x: 120,
         y: 50,
      });
      expect(dir).toBe(1);
      expect(fieldsOf(walls[2])).toEqual([
         0,
         30,
         30,
         0,
         0,
         1,
      ]);
      expect(walls[2].threshold).toEqual({
         sight: 5,
         light: 5,
         sound: null,
         attenuation: false,
      });
      expect(walls[2].flags).toEqual({ 'wiretap-markup': {
         home: 'L1',
         run: 'r1',
         opening: 'o1',
      } });
   });

   it('a close-up window with no inside point is one two-way proximity wall', () => {
      /** @type {object} A close-up window. */
      const opening = {
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'window',
         style: 'closeup',
      };
      /** @type {object[]} The wall data the run becomes. */
      const walls = runsToWallData([straightRun([opening])], options);
      expect(walls).toHaveLength(3);
      expect(fieldsOf(walls[1])).toEqual([
         20,
         30,
         30,
         0,
         0,
         0,
      ]);
      expect(walls[1].threshold).toEqual({
         sight: 5,
         light: 5,
         sound: null,
         attenuation: false,
      });
   });

   it('a window with an inside point on its line is the two-way single wall', () => {
      /** @type {object} A close-up window whose inside point lies on the run's line. */
      const opening = {
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'window',
         style: 'closeup',
         inside: [
            120,
            0,
         ],
      };
      /** @type {object[]} The wall data the run becomes. */
      const walls = runsToWallData([straightRun([opening])], options);
      expect(walls).toHaveLength(3);
      expect(walls[1].dir).toBe(0);
   });

   it('a window with no style takes the setting', () => {
      /** @type {object} An unstyled window. */
      const opening = {
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'window',
      };
      /** @type {object[]} The walls under the close-up setting. */
      const walls = runsToWallData([straightRun([opening])], {
         ...options,
         windowStyle: 'closeup',
      });
      expect(fieldsOf(walls[1])).toEqual([
         20,
         30,
         30,
         0,
         0,
         0,
      ]);
   });

   it('a window wider than one space defaults to 2 spaces', () => {
      /** @type {object} A 60 px close-up window on 50 px spaces. */
      const opening = {
         id: 'o1',
         from: 100,
         to: 160,
         kind: 'window',
         style: 'closeup',
      };
      /** @type {object[]} The wall data the run becomes. */
      const walls = runsToWallData([straightRun([opening])], options);
      expect(walls[1].threshold.sight).toBe(10);
   });
});

describe('levels and the home level', () => {
   /** @type {object} The options map_commit passes for level L1. */
   const commitOptions = {
      ...options,
      home: 'L1',
   };

   /**
    * Build a one-segment wall run with the given levels.
    * @param {'all' | string[] | undefined} levels - The run's levels, absent for the home level only.
    * @returns {object} A run from (0, 0) to (100, 0) with no openings.
    */
   function levelRun(levels) {
      /** @type {object} The run without levels. */
      const run = {
         id: 'r1',
         kind: 'wall',
         points: [
            0,
            0,
            100,
            0,
         ],
         openings: [],
      };
      return levels === undefined
         ? run
         : {
            ...run,
            levels,
         };
   }

   it('map_commit walls carry the home level in the flag', () => {
      /** @type {object[]} The walls of a run with a door, written for home level L1. */
      const walls = runsToWallData([straightRun([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'door',
      }])], commitOptions);
      expect(walls.map((wall) => wall.flags['wiretap-markup'])).toEqual([
         {
            home: 'L1',
            run: 'r1',
         },
         {
            home: 'L1',
            run: 'r1',
            opening: 'o1',
         },
         {
            home: 'L1',
            run: 'r1',
         },
      ]);
   });

   it('a run with no levels writes walls on its home level only', () => {
      /** @type {object[]} The walls of a run with a door and no levels. */
      const walls = runsToWallData([straightRun([{
         id: 'o1',
         from: 100,
         to: 140,
         kind: 'door',
      }])], commitOptions);
      expect(walls).toHaveLength(3);
      expect(walls.map((wall) => wall.levels)).toEqual([
         ['L1'],
         ['L1'],
         ['L1'],
      ]);
   });

   it('a run with a level list writes one wall per piece with those levels', () => {
      /** @type {object[]} The walls of a one-segment run shared by L1 and L2. */
      const walls = runsToWallData([levelRun([
         'L1',
         'L2',
      ])], commitOptions);
      expect(walls).toHaveLength(1);
      expect(walls[0].levels).toEqual([
         'L1',
         'L2',
      ]);
      expect(walls[0].flags).toEqual({ 'wiretap-markup': {
         home: 'L1',
         run: 'r1',
      } });
   });

   it('a run marked all writes walls with no level set', () => {
      /** @type {object[]} The walls of a one-segment run on every level. */
      const walls = runsToWallData([levelRun('all')], commitOptions);
      expect(walls).toHaveLength(1);
      expect(walls[0].levels).toEqual([]);
      expect(walls[0].flags).toEqual({ 'wiretap-markup': {
         home: 'L1',
         run: 'r1',
      } });
   });

   it('auto walls data has no home: source auto, then run', () => {
      /** @type {object[]} The walls of a run written as auto walls writes them: a source and no home. */
      const walls = runsToWallData([levelRun(undefined)], {
         ...options,
         source: 'auto',
      });
      expect(walls).toHaveLength(1);
      expect(Object.keys(walls[0].flags['wiretap-markup'])).toEqual([
         'source',
         'run',
      ]);
      expect(walls[0].flags['wiretap-markup']).toEqual({
         source: 'auto',
         run: 'r1',
      });
   });

   it('wallLevels gives [] for all, the list, or the home level', () => {
      expect(wallLevels(levelRun('all'), 'L1')).toEqual([]);
      expect(wallLevels(levelRun([
         'L1',
         'L3',
      ]), 'L1')).toEqual([
         'L1',
         'L3',
      ]);
      expect(wallLevels(levelRun(undefined), 'L1')).toEqual(['L1']);
   });
});

describe('windowSpaces', () => {
   it('uses the opening value, else 1 space up to the grid size and 2 above it', () => {
      expect(windowSpaces({
         from: 0,
         to: 50,
      }, 50)).toBe(1);
      expect(windowSpaces({
         from: 0,
         to: 51,
      }, 50)).toBe(2);
      expect(windowSpaces({
         from: 0,
         to: 200,
         spaces: 0.5,
      }, 50)).toBe(0.5);
   });
});

describe('outsideDirection', () => {
   it('matches Foundry orient2dFast on both sides and is null on the line', () => {
      /** @type {{ x: number, y: number }} The wall start. */
      const a = {
         x: 0,
         y: 0,
      };
      /** @type {{ x: number, y: number }} The wall end. */
      const b = {
         x: 100,
         y: 0,
      };
      // orient2dFast(a, b, c) = (a.y - c.y) * (b.x - c.x) - (a.x - c.x) * (b.y - c.y).
      // c = (50, 50): (0 - 50) * (100 - 50) - (0 - 50) * (0 - 50) = -2500 - 2500 = -5000, so c is on the left.
      expect(outsideDirection(a, b, {
         x: 50,
         y: 50,
      })).toBe(1);
      // c = (50, -50): (0 + 50) * 50 - (0 - 50) * (0 + 50) = 2500 + 2500 = 5000, so c is on the right.
      expect(outsideDirection(a, b, {
         x: 50,
         y: -50,
      })).toBe(2);
      expect(outsideDirection(a, b, {
         x: 50,
         y: 0,
      })).toBeNull();
   });
});

describe('commitBlockers', () => {
   it('lists unknown openings and, under mixed only, unstyled windows', () => {
      /** @type {object[]} A run with an unknown opening, an unstyled window and a styled window. */
      const runs = [
         {
            id: 'r1',
            kind: 'wall',
            points: [
               0,
               0,
               300,
               0,
            ],
            openings: [
               {
                  id: 'o1',
                  from: 0,
                  to: 10,
                  kind: 'unknown',
               },
               {
                  id: 'o2',
                  from: 20,
                  to: 30,
                  kind: 'window',
               },
               {
                  id: 'o3',
                  from: 40,
                  to: 50,
                  kind: 'window',
                  style: 'clear',
               },
            ],
          },
      ];
      expect(commitBlockers(runs, 'mixed')).toEqual({
         unknown: ['o1'],
         unstyled: ['o2'],
      });
      expect(commitBlockers(runs, 'clear')).toEqual({
         unknown: ['o1'],
         unstyled: [],
      });
   });
});
