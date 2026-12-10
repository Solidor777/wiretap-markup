import { polylineLength, projectOnPolyline, slicePolyline } from '~/draft/geometry.js';

/** @typedef {(string | number)[]} IssueRow */
/**
 * @typedef {object} LevelContext
 * @property {string} levelId - The id of the level whose draft is checked: the home level of its runs.
 * @property {string[]} levelIds - The ids of every level the scene has.
 * @property {{ levelId: string, draft: import('~/draft/model.js').Draft }[]} others - The scene's other drafts held
 * in memory, each with its home level; the checked level's draft is not among them.
 * @property {(levelId: string) => { id: string, c: number[], move: number, door: number }[]} walls - Lists the
 * committed walls that stand on a level.
 * @property {number} tolerance - The merge tolerance in scene px: how close two runs must lie to be the same wall.
 */

/**
 * @typedef {object} NamedSegments
 * @property {string} name - The name a row gives the wall: a wall document id, or `<home level>:<run id>`.
 * @property {number[][]} segments - The movement-blocking segments, each [x0, y0, x1, y1] in scene px.
 */

/** @type {number} Foundry's door type of a wall with no door (`WALL_DOOR_TYPES.NONE`, common/constants.mjs:1530). */
const DOOR_NONE = 0;
/** @type {number} Foundry's movement type movement passes (`WALL_MOVEMENT_TYPES.NONE`, common/constants.mjs:1586). */
const MOVE_NONE = 0;
/** @type {string[]} The opening kinds that leave a drafted run open to movement. */
const OPEN_KINDS = [
   'door',
   'secret',
   'gap',
   'unknown',
];

/**
 * Find the orientation of three points: the sign of the cross product of (b - a) and (c - a).
 * @param {number} ax - The x of the first point.
 * @param {number} ay - The y of the first point.
 * @param {number} bx - The x of the second point.
 * @param {number} by - The y of the second point.
 * @param {number} cx - The x of the third point.
 * @param {number} cy - The y of the third point.
 * @returns {number} 1 for a counter-clockwise turn, -1 for a clockwise turn, 0 when the points are collinear.
 */
function orientation(ax, ay, bx, by, cx, cy) {
   return Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
}

/**
 * Tell whether two segments cross properly: their interiors meet at one point, so a shared end point, an end that
 * touches the other segment or collinear overlap does not count. Algorithm: the standard orientation test for two
 * segments (each segment's ends lie strictly on opposite sides of the other's line).
 * @param {number[]} p - The first segment [x0, y0, x1, y1].
 * @param {number[]} q - The second segment [x0, y0, x1, y1].
 * @returns {boolean} True when the segments cross properly.
 */
function segmentsCross(p, q) {
   return (
      orientation(p[0], p[1], p[2], p[3], q[0], q[1]) * orientation(p[0], p[1], p[2], p[3], q[2], q[3]) < 0 &&
      orientation(q[0], q[1], q[2], q[3], p[0], p[1]) * orientation(q[0], q[1], q[2], q[3], p[2], p[3]) < 0
   );
}

/**
 * Split a flat point list into its segments.
 * @param {number[]} points - The flat [x0, y0, x1, y1, ...] vertices.
 * @param {boolean} closed - Whether the last point joins back to the first.
 * @returns {number[][]} The segments, each [x0, y0, x1, y1], in point order.
 */
function segmentsOf(points, closed) {
   /** @type {number[][]} The segments found so far. */
   const segments = [];
   for (let i = 2; i < points.length; i += 2) {
      segments.push([
         points[i - 2],
         points[i - 1],
         points[i],
         points[i + 1],
      ]);
   }
   if (closed) {
      segments.push([
         points[points.length - 2],
         points[points.length - 1],
         points[0],
         points[1],
      ]);
   }
   return segments;
}

/**
 * List the movement-blocking segments of a drafted run: the stretches outside its door, secret, gap and unknown
 * openings. Curtain runs block nothing.
 * @param {import('~/draft/model.js').Run} run - The drafted run whose blocking stretches are cut into segments.
 * @returns {number[][]} The segments, each [x0, y0, x1, y1].
 */
function runSegments(run) {
   if (run.kind === 'curtain') {
      return [];
   }
   /** @type {number[][]} The segments of the blocking stretches. */
   const segments = [];
   /**
    * Add the segments of one blocking stretch.
    * @param {number} from - The start offset along the run.
    * @param {number} to - The end offset along the run.
    * @returns {void}
    */
   const addStretch = (from, to) => {
      if (to > from) {
         segments.push(...segmentsOf(slicePolyline(run.points, from, to), false));
      }
   };
   /** @type {number} The offset where the current blocking stretch starts. */
   let cursor = 0;
   for (const opening of run.openings) {
      if (OPEN_KINDS.includes(opening.kind)) {
         addStretch(cursor, opening.from);
         cursor = opening.to;
      }
   }
   addStretch(cursor, polylineLength(run.points));
   return segments;
}

/**
 * Tell whether a drafted run stands on a level: its draft's level is that level, its `levels` list holds it, or its
 * `levels` is `'all'`.
 * @param {import('~/draft/model.js').Run} run - The drafted run whose levels are read.
 * @param {string} home - The level of the draft that holds the run.
 * @param {string} levelId - The level asked about.
 * @returns {boolean} True when the run's walls stand on the level.
 */
function runOnLevel(run, home, levelId) {
   return home === levelId || run.levels === 'all' || (Array.isArray(run.levels) && run.levels.includes(levelId));
}

/**
 * List the walls that block movement on a level: its committed walls with no door that movement does not pass, and
 * the blocking stretches of every drafted run on that level, from the checked draft and the others held in memory.
 * @param {import('~/draft/model.js').Draft} draft - The checked draft.
 * @param {LevelContext} context - The level context.
 * @param {string} levelId - The level whose walls are listed.
 * @returns {NamedSegments[]} The committed walls first, then the drafted runs, in draft order.
 */
function wallsOn(draft, context, levelId) {
   /** @type {NamedSegments[]} The blocking walls of the level. */
   const found = [];
   for (const wall of context.walls(levelId)) {
      if (wall.move !== MOVE_NONE && wall.door === DOOR_NONE) {
         found.push({
            name: wall.id,
            segments: [wall.c],
         });
      }
   }
   /** @type {{ levelId: string, draft: import('~/draft/model.js').Draft }[]} Every draft held, the checked first. */
   const drafts = [
      {
         levelId: context.levelId,
         draft,
      },
      ...context.others,
   ];
   for (const held of drafts) {
      for (const run of held.draft.runs) {
         if (runOnLevel(run, held.levelId, levelId)) {
            found.push({
               name: `${held.levelId}:${run.id}`,
               segments: runSegments(run),
            });
         }
      }
   }
   return found;
}

/**
 * Check the draft's level links. A link with fewer than two levels or a level the scene lacks gives a
 * `["link-levels", linkId]` row. On each of its levels the scene has, a link whose outline (the closing edge
 * included) crosses a wall that blocks movement there gives one `["link-wall", linkId, levelId, wallName]` row per
 * wall: a committed wall by its id, a drafted run as `<home level>:<run id>`.
 * @param {import('~/draft/model.js').Draft} draft - The checked draft, whose links are checked.
 * @param {LevelContext} context - The level context.
 * @returns {{ levels: IssueRow[], walls: IssueRow[] }} The link-levels rows and the link-wall rows, in link order.
 */
export function linkRows(draft, context) {
   /** @type {IssueRow[]} The link-levels rows. */
   const levels = [];
   /** @type {IssueRow[]} The link-wall rows. */
   const walls = [];
   for (const link of draft.links) {
      if (link.levels.length < 2 || link.levels.some((id) => !context.levelIds.includes(id))) {
         levels.push([
            'link-levels',
            link.id,
         ]);
      }
      /** @type {number[][]} The outline's edges, the closing edge included. */
      const edges = segmentsOf(link.points, true);
      for (const levelId of link.levels) {
         if (!context.levelIds.includes(levelId)) {
            continue;
         }
         for (const wall of wallsOn(draft, context, levelId)) {
            if (wall.segments.some((segment) => edges.some((edge) => segmentsCross(edge, segment)))) {
               walls.push([
                  'link-wall',
                  link.id,
                  levelId,
                  wall.name,
               ]);
            }
         }
      }
   }
   return {
      levels,
      walls,
   };
}

/**
 * Tell whether every point of one run lies within a distance of another run's segments.
 * @param {number[]} points - The flat points that are measured.
 * @param {number[]} line - The flat points of the run they are measured against.
 * @param {number} tolerance - The distance in scene px.
 * @returns {boolean} True when no point lies further than the distance.
 */
function pointsNear(points, line, tolerance) {
   for (let i = 0; i < points.length; i += 2) {
      if (projectOnPolyline(line, points[i], points[i + 1]).distance > tolerance) {
         return false;
      }
   }
   return true;
}

/**
 * Suggest shared walls: pair each run of the checked draft with each run of another level's draft held in memory
 * that has the same kind and lies on it, every point of each within the tolerance of the other run's segments, in
 * either point order. A run that already lists the other level still gets a row, because the other draft holds a
 * duplicate of it.
 * @param {import('~/draft/model.js').Draft} draft - The checked draft.
 * @param {LevelContext} context - The level context: the other drafts and the tolerance.
 * @returns {IssueRow[]} One `["shared", runId, otherLevelId, otherRunId]` row per pair, in run order.
 */
export function sharedRows(draft, context) {
   /** @type {IssueRow[]} The shared rows. */
   const rows = [];
   for (const run of draft.runs) {
      for (const other of context.others) {
         for (const candidate of other.draft.runs) {
            if (
               candidate.kind === run.kind &&
               pointsNear(run.points, candidate.points, context.tolerance) &&
               pointsNear(candidate.points, run.points, context.tolerance)
            ) {
               rows.push([
                  'shared',
                  run.id,
                  other.levelId,
                  candidate.id,
               ]);
            }
         }
      }
   }
   return rows;
}
