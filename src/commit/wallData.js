import { FLAG_SCOPE } from '~/constants.js';
import { polylineLength, slicePolyline } from '~/draft/geometry.js';

/**
 * @typedef {object} WallOptions
 * @property {string} levelId - The level a run with no `levels` is written to.
 * @property {number} gridSize - The scene's pixels per space.
 * @property {number} distance - The grid distance units per space.
 * @property {'clear' | 'closeup' | 'mixed'} windowStyle - The Default window style setting.
 * @property {'auto'} [source] - Marks every wall's flag with this source.
 * @property {string} [home] - The home level named in every wall's flag: the level whose draft owns the wall.
 */

/** @typedef {{ move: number, sight: number, light: number, sound: number }} Restrictions */

/** @type {number} Foundry's normal restriction: the wall blocks. */
const NORMAL = 20;
/** @type {number} Foundry's proximity restriction: senses pass within the threshold distance. */
const PROXIMITY = 30;
/** @type {number} Foundry's unrestricted value. */
const NONE = 0;
/** @type {number} Foundry's wall direction LEFT: the edge is ignored by viewers on its left side. */
const DIR_LEFT = 1;
/** @type {number} Foundry's wall direction RIGHT: the edge is ignored by viewers on its right side. */
const DIR_RIGHT = 2;

/** @type {Readonly<Record<string, Restrictions>>} The restrictions of each run kind. */
const RUN_RESTRICTIONS = Object.freeze({
   wall: {
      move: NORMAL,
      sight: NORMAL,
      light: NORMAL,
      sound: NORMAL,
   },
   fence: {
      move: NORMAL,
      sight: NONE,
      light: NONE,
      sound: NONE,
   },
   curtain: {
      move: NONE,
      sight: NORMAL,
      light: NORMAL,
      sound: NONE,
   },
});

/**
 * Pick the `dir` value of a one-sided close-up wall so it blocks sight from outside and passes it from inside.
 * Foundry's `orient2dFast(a, b, c)` is `(a.y - c.y) * (b.x - c.x) - (a.x - c.x) * (b.y - c.y)`; the edge's
 * `orientPoint` reads a negative value as the point being on the edge's left. The sight sweep ignores a one-sided
 * edge for a viewer on the side that equals `dir`, so the wall names the side the inside point is on.
 * @param {{ x: number, y: number }} a - The start of the window wall.
 * @param {{ x: number, y: number }} b - The end of the window wall.
 * @param {{ x: number, y: number }} inside - A scene point on the inside of the window.
 * @returns {1 | 2 | null} The `dir` value, or null when the inside point lies on the wall's line.
 */
export function closeupDirection(a, b, inside) {
   /** @type {number} Foundry's orientation of the inside point against the wall. */
   const orientation = (a.y - inside.y) * (b.x - inside.x) - (a.x - inside.x) * (b.y - inside.y);
   if (orientation === 0) {
      return null;
   }
   return orientation < 0 ? DIR_LEFT : DIR_RIGHT;
}

/**
 * Count the spaces a close-up window shows: the opening's own value, else one space for a window no wider than a
 * space and two for a wider one.
 * @param {import('~/draft/model.js').Opening} opening - The window opening, with its span and optional spaces.
 * @param {number} gridSize - The scene's pixels per space.
 * @returns {number} The close-up distance in spaces.
 */
export function windowSpaces(opening, gridSize) {
   return opening.spaces ?? (opening.to - opening.from <= gridSize ? 1 : 2);
}

/**
 * Find the openings that stop a commit.
 * @param {import('~/draft/model.js').Run[]} runs - The draft runs.
 * @param {string} windowStyle - The Default window style setting.
 * @returns {{ unknown: string[], unstyled: string[] }} The ids of unknown openings, and of windows with no style
 * while the setting is `mixed`.
 */
export function commitBlockers(runs, windowStyle) {
   /** @type {string[]} The ids of unknown openings. */
   const unknown = [];
   /** @type {string[]} The ids of windows that need a style. */
   const unstyled = [];
   for (const run of runs) {
      for (const opening of run.openings) {
         if (opening.kind === 'unknown') {
            unknown.push(opening.id);
         } else if (opening.kind === 'window' && opening.style === undefined && windowStyle === 'mixed') {
            unstyled.push(opening.id);
         }
      }
   }
   return {
      unknown,
      unstyled,
   };
}

/**
 * List the levels a run's walls are written to. A run marked `all` is written in Foundry's every-level form, no level
 * set (`FV/common/documents/wall.mjs:57`, a `SceneLevelsSetField`); a run with no levels is on its home level only.
 * @param {import('~/draft/model.js').Run} run - The draft run, with its optional `levels`.
 * @param {string} levelId - The home level of the run's draft.
 * @returns {string[]} The wall `levels` value: empty for `all`, the run's list, else the home level alone.
 */
export function wallLevels(run, levelId) {
   if (run.levels === 'all') {
      return [];
   }
   return run.levels ?? [levelId];
}

/**
 * Build a wall's module flag value: the source, then the home level, each only when given, then the run and opening.
 * @param {{ run: string, opening?: string }} flag - The run, and the opening on an opening piece.
 * @param {WallOptions} options - The scene facts; `source` and `home` mark the flag.
 * @returns {{ source?: string, home?: string, run: string, opening?: string }} The flag value.
 */
function flagOf(flag, options) {
   /** @type {{ source?: string, home?: string }} The marks that come before the run. */
   const marks = {};
   if (options.source !== undefined) {
      marks.source = options.source;
   }
   if (options.home !== undefined) {
      marks.home = options.home;
   }
   return {
      ...marks,
      ...flag,
   };
}

/**
 * Build one wall document, or nothing when its rounded ends coincide.
 * @param {number[]} segment - The two end points, `[x1, y1, x2, y2]`.
 * @param {Partial<Restrictions> & { door?: number, dir?: number, threshold?: object }} fields - The restriction,
 * door, direction and threshold values of the wall.
 * @param {{ source?: string, home?: string, run: string, opening?: string }} flag - The module flag value.
 * @param {string[]} levels - The levels the wall belongs to; empty for every level.
 * @returns {object | null} The wall data, or null for a zero-length wall.
 */
function makeWall(segment, fields, flag, levels) {
   /** @type {number[]} The ends rounded to integers. */
   const c = segment.map(Math.round);
   if (c[0] === c[2] && c[1] === c[3]) {
      return null;
   }
   /** @type {object} The wall document data. */
   const wall = {
      c,
      levels,
      move: fields.move,
      sight: fields.sight,
      light: fields.light,
      sound: fields.sound,
      door: fields.door ?? 0,
      ds: 0,
      dir: fields.dir ?? 0,
   };
   if (fields.threshold) {
      wall.threshold = fields.threshold;
   }
   wall.flags = { [FLAG_SCOPE]: flag };
   return wall;
}

/**
 * Split a piece's points into one segment per vertex pair.
 * @param {number[]} points - The flat point list of the piece.
 * @returns {number[][]} The segments, each `[x1, y1, x2, y2]`.
 */
function segmentsOf(points) {
   /** @type {number[][]} The vertex-pair segments, in order along the piece. */
   const segments = [];
   for (let i = 0; i + 3 < points.length; i += 2) {
      segments.push(points.slice(i, i + 4));
   }
   return segments;
}

/**
 * Build the walls of one window segment.
 * @param {number[]} segment - The segment's two ends.
 * @param {import('~/draft/model.js').Opening} opening - The window opening, which may name an inside point.
 * @param {'clear' | 'closeup'} style - The window's resolved style.
 * @param {number} threshold - The close-up distance in grid distance units.
 * @param {(fields: object) => (object | null)} make - Builds a wall of this piece from its fields.
 * @returns {(object | null)[]} The walls: one, or two for a close-up window with an inside side.
 */
function windowWalls(segment, opening, style, threshold, make) {
   if (style === 'clear') {
      return [make({
         move: NORMAL,
         sight: NONE,
         light: NONE,
         sound: NONE,
      })];
   }
   /** @type {object} The proximity threshold of the close-up wall. */
   const proximity = {
      sight: threshold,
      light: threshold,
      sound: null,
      attenuation: false,
   };
   /** @type {1 | 2 | null} The one-sided direction, when the window has an inside side. */
   const dir = opening.inside
      ? closeupDirection(
         {
            x: segment[0],
            y: segment[1],
         },
         {
            x: segment[2],
            y: segment[3],
         },
         {
            x: opening.inside[0],
            y: opening.inside[1],
         },
      )
      : null;
   if (dir === null) {
      return [make({
         move: NORMAL,
         sight: PROXIMITY,
         light: PROXIMITY,
         sound: NONE,
         threshold: proximity,
      })];
   }
   return [
      make({
         move: NORMAL,
         sight: NONE,
         light: NONE,
         sound: NONE,
      }),
      make({
         move: NONE,
         sight: PROXIMITY,
         light: PROXIMITY,
         sound: NONE,
         dir,
         threshold: proximity,
      }),
   ];
}

/**
 * Build the walls of one opening.
 * @param {import('~/draft/model.js').Run} run - The run that holds the opening.
 * @param {import('~/draft/model.js').Opening} opening - The opening to turn into walls.
 * @param {WallOptions} options - The scene facts and the window style setting.
 * @returns {(object | null)[]} The walls of the opening, none for a gap.
 */
function openingWalls(run, opening, options) {
   if (opening.kind === 'gap') {
      return [];
   }
   /** @type {number[]} The opening's points along the run. */
   const points = slicePolyline(run.points, opening.from, opening.to);
   /** @type {{ source?: string, home?: string, run: string, opening: string }} The module flag value. */
   const flag = flagOf({
      run: run.id,
      opening: opening.id,
   }, options);
   /** @type {string[]} The levels the opening's walls are written to. */
   const levels = wallLevels(run, options.levelId);
   /** @type {(string | undefined)} The window style, from the opening or the setting. */
   const style = opening.style ?? (options.windowStyle === 'closeup' ? 'closeup' : 'clear');
   /** @type {number} The close-up distance in grid distance units. */
   const threshold = windowSpaces(opening, options.gridSize) * options.distance;
   /** @type {(object | null)[]} The walls built so far. */
   const walls = [];
   for (const segment of segmentsOf(points)) {
      /**
       * Build one wall of this segment.
       * @param {object} fields - The wall fields.
       * @returns {object | null} The wall data.
       */
      const make = (fields) => makeWall(segment, fields, flag, levels);
      if (opening.kind === 'window') {
         walls.push(...windowWalls(segment, opening, style, threshold, make));
      } else {
         walls.push(make({
            ...RUN_RESTRICTIONS[run.kind],
            door: opening.kind === 'secret' ? 2 : 1,
         }));
      }
   }
   return walls;
}

/**
 * Turn draft runs into Foundry wall data: each run is cut at its openings, each piece at its bends. A shared run is
 * written once, each wall listing the run's levels.
 * @param {import('~/draft/model.js').Run[]} runs - The draft runs; no opening is `unknown`.
 * @param {WallOptions} options - The scene facts and the window style setting.
 * @returns {object[]} The wall data, in run order, then along each run.
 */
export function runsToWallData(runs, options) {
   /** @type {(object | null)[]} The walls built so far. */
   const walls = [];
   for (const run of runs) {
      /** @type {number} The run's length. */
      const length = polylineLength(run.points);
      /** @type {number} The offset the next plain piece starts at. */
      let cursor = 0;
      /** @type {string[]} The levels the run's walls are written to. */
      const levels = wallLevels(run, options.levelId);
      /**
       * Add the plain run piece between two offsets.
       * @param {number} from - The start offset.
       * @param {number} to - The end offset.
       * @returns {void}
       */
      const addPlain = (from, to) => {
         if (to <= from) {
            return;
         }
         for (const segment of segmentsOf(slicePolyline(run.points, from, to))) {
            walls.push(makeWall(
               segment,
               RUN_RESTRICTIONS[run.kind],
               flagOf({ run: run.id }, options),
               levels,
            ));
         }
      };
      for (const opening of run.openings) {
         addPlain(cursor, opening.from);
         walls.push(...openingWalls(run, opening, options));
         cursor = opening.to;
      }
      addPlain(cursor, length);
   }
   return walls.filter((wall) => wall !== null);
}
