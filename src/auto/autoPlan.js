import { AUTO_SOURCE, FLAG_SCOPE } from '~/constants.js';
import { runsToWallData } from '~/commit/wallData.js';
import { wallsOnLevel } from '~/view/walls.js';

/**
 * @typedef {object} AutoWallsPlan
 * @property {object[]} data - The wall data to create, every wall flagged as auto.
 * @property {number} doors - The door and secret door openings.
 * @property {number} windows - The window openings.
 * @property {number} gaps - The gap openings; they write no wall.
 * @property {object[]} earlier - The earlier auto walls the new walls replace.
 */

/**
 * Copy a draft with every unknown opening turned into a gap, so the detector's unclassified openings leave a hole.
 * @param {import('~/draft/model.js').Draft} draft - The detected draft; it is not changed.
 * @returns {import('~/draft/model.js').Draft} The copy.
 */
export function openingsAsGaps(draft) {
   /** @type {import('~/draft/model.js').Draft} The draft copy. */
   const copy = structuredClone(draft);
   for (const run of copy.runs) {
      for (const opening of run.openings) {
         if (opening.kind === 'unknown') {
            opening.kind = 'gap';
         }
      }
   }
   return copy;
}

/**
 * Tell whether a point lies inside a region, edges included.
 * @param {number} x - The point's x in scene px.
 * @param {number} y - The point's y in scene px.
 * @param {import('~/view/plan.js').Region} region - The rectangle the point is tested against.
 * @returns {boolean} True when the point is inside or on the edge.
 */
function inside(x, y, region) {
   return x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height;
}

/**
 * List the walls auto walls placed earlier on a level.
 * @param {{ walls: Iterable<object> }} scene - The scene document.
 * @param {string} levelId - The level whose walls are listed.
 * @param {import('~/view/plan.js').Region} [region] - When given, only walls with both ends inside it, edges included.
 * @returns {object[]} The walls placed by an earlier auto walls run that the new run replaces.
 */
export function earlierAutoWalls(scene, levelId, region) {
   return wallsOnLevel(scene, levelId).filter((wall) => {
      if (wall.flags?.[FLAG_SCOPE]?.source !== AUTO_SOURCE) {
         return false;
      }
      return region === undefined
         || (inside(wall.c[0], wall.c[1], region) && inside(wall.c[2], wall.c[3], region));
   });
}

/**
 * Plan an auto walls run: the walls to create and the earlier auto walls they replace.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved scene and level.
 * @param {import('~/draft/model.js').Draft} draft - The detected draft.
 * @param {{ windowStyle: string, region?: import('~/view/plan.js').Region }} options - The Default window style
 * setting and, for a region run, the clipped region the detector read.
 * @returns {AutoWallsPlan} The data, the opening counts and the walls to replace.
 */
export function planAutoWalls(target, draft, options) {
   /** @type {import('~/draft/model.js').Draft} The draft with no unknown opening. */
   const resolved = openingsAsGaps(draft);
   /** @type {object[]} The wall data. */
   const data = runsToWallData(resolved.runs, {
      levelId: target.levelId,
      gridSize: target.gridSize,
      distance: target.distance,
      windowStyle: options.windowStyle,
      source: AUTO_SOURCE,
   });
   /** @type {number} The door and secret door openings. */
   let doors = 0;
   /** @type {number} The window openings. */
   let windows = 0;
   /** @type {number} The gap openings. */
   let gaps = 0;
   for (const run of resolved.runs) {
      for (const opening of run.openings) {
         if (opening.kind === 'door' || opening.kind === 'secret') {
            doors += 1;
         } else if (opening.kind === 'window') {
            windows += 1;
         } else if (opening.kind === 'gap') {
            gaps += 1;
         }
      }
   }
   return {
      data,
      doors,
      windows,
      gaps,
      earlier: earlierAutoWalls(target.scene, target.levelId, options.region),
   };
}
