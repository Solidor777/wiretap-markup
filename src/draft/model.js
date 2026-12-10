import { MarkupError } from '~/errors.js';
import { pointAtOffset, polylineLength, projectOnPolyline } from '~/draft/geometry.js';
import { findLink, moveOrInsertLinkPoint, opLink, setLink } from '~/draft/links.js';
import { fail, isNumber, readIndex, readLevelList, readPoints } from '~/draft/opInput.js';

export { LINK_KINDS } from '~/draft/links.js';

/** @typedef {'wall' | 'fence' | 'curtain'} RunKind */
/** @typedef {'unknown' | 'door' | 'secret' | 'window' | 'gap'} OpeningKind */
/**
 * @typedef {object} Opening
 * @property {string} id - `o<n>`.
 * @property {number} from - Arc-length offset of the start along the run, scene px, 0.1 precision.
 * @property {number} to - Offset of the end; to - from >= 1.
 * @property {OpeningKind} kind - What the opening is.
 * @property {'clear' | 'closeup'} [style] - Windows only.
 * @property {number} [spaces] - Windows only: close-up distance in spaces, 0.25 to 20.
 * @property {[number, number]} [inside] - Windows only: a scene point on the inside of the window.
 */
/**
 * @typedef {object} Run
 * @property {string} id - `r<n>`.
 * @property {RunKind} kind - What the run is.
 * @property {number[]} points - Integer scene coordinates, at least two points.
 * @property {Opening[]} openings - Sorted by `from`, never overlapping.
 * @property {string[] | 'all'} [levels] - The levels the run's walls stand on: absent for the home level alone, a list
 * that holds the home level, or `all` for every level.
 */
/** @typedef {import('~/draft/links.js').Link} Link */
/**
 * @typedef {object} Draft
 * @property {Run[]} runs - The runs, in the order they were made.
 * @property {Link[]} links - The level links, in the order they were made.
 * @property {number} nextRun - The number of the next run id.
 * @property {number} nextOpening - The number of the next opening id.
 * @property {number} nextLink - The number of the next link id.
 */
/**
 * @typedef {{ op: string, id?: string, with?: string, at?: number, points?: number[], kind?: string,
 * style?: string, spaces?: number, inside?: number[], levels?: string[] }} EditOp
 */
/** @typedef {import('~/draft/opInput.js').EditBounds} EditBounds */

/** @type {Record<RunKind, OpeningKind[]>} The opening kinds each run kind accepts. */
export const OPENING_KINDS_BY_RUN = {
   wall: [
      'unknown',
      'door',
      'secret',
      'window',
      'gap',
   ],
   fence: [
      'unknown',
      'door',
      'gap',
   ],
   curtain: [
      'unknown',
      'gap',
   ],
};

/** @type {string[]} The fields an edit op may carry; any other field is refused. */
const OP_FIELDS = [
   'op',
   'id',
   'with',
   'at',
   'points',
   'kind',
   'style',
   'spaces',
   'inside',
   'levels',
];

/** @type {string[]} The window styles. */
const WINDOW_STYLES = [
   'clear',
   'closeup',
];
/** @type {number} The smallest close-up distance in spaces. */
const SPACES_MIN = 0.25;
/** @type {number} The largest close-up distance in spaces. */
const SPACES_MAX = 20;
/** @type {number} The shortest opening in scene px. */
const OPENING_MIN_LENGTH = 1;
/** @type {number} The distance in scene px under which two run ends are one point. */
const JOIN_GAP_MIN = 1;

/**
 * Round an offset to 0.1 px.
 * @param {number} value - The offset.
 * @returns {number} The rounded offset.
 */
function round1(value) {
   return Math.round(value * 10) / 10;
}

/**
 * Create an empty draft.
 * @returns {Draft} The empty draft.
 */
export function createDraft() {
   return {
      runs: [],
      links: [],
      nextRun: 1,
      nextOpening: 1,
      nextLink: 1,
   };
}

/**
 * Count the openings of all runs.
 * @param {Draft} draft - The draft whose runs are counted.
 * @returns {number} The opening count.
 */
export function countOpenings(draft) {
   return draft.runs.reduce((sum, run) => sum + run.openings.length, 0);
}

/**
 * Find a run by id.
 * @param {Draft} draft - The draft to search.
 * @param {unknown} id - The id an op named; any type, since agents send it.
 * @returns {Run} The run with the given id.
 * @throws {MarkupError} ID_UNKNOWN.
 */
function getRun(draft, id) {
   /** @type {Run | undefined} The run with the given id, if any. */
   const run = draft.runs.find((candidate) => candidate.id === id);
   if (!run) {
      fail('ID_UNKNOWN', `no run ${String(id)}`);
   }
   return run;
}

/**
 * Find an opening by id.
 * @param {Draft} draft - The draft to search.
 * @param {unknown} id - The id an op named; any type, since agents send it.
 * @returns {{ run: Run, opening: Opening } | undefined} The opening and its run, or undefined.
 */
function findOpening(draft, id) {
   for (const run of draft.runs) {
      /** @type {Opening | undefined} The opening with the given id, if any. */
      const opening = run.openings.find((candidate) => candidate.id === id);
      if (opening) {
         return {
            run,
            opening,
         };
      }
   }
   return undefined;
}

/**
 * Read the levels of a run. `['all']` means every level; a list must hold the home level and only levels of the scene.
 * @param {unknown} levels - The level list from an op.
 * @param {EditBounds} bounds - The bounds that carry the home level and the scene's level ids.
 * @returns {string[] | 'all' | undefined} `all`, the list, or undefined for the home level alone.
 * @throws {MarkupError} LEVELS_INVALID.
 */
function readRunLevels(levels, bounds) {
   if (Array.isArray(levels) && levels.length === 1 && levels[0] === 'all') {
      return 'all';
   }
   /** @type {string[]} The level ids. */
   const list = readLevelList(levels);
   if (!list.includes(bounds.levelId) || !list.every((id) => bounds.levelIds.includes(id))) {
      fail('LEVELS_INVALID', `levels must be ['all'] or scene levels that include the home level ${bounds.levelId}`);
   }
   return list.length === 1 ? undefined : list;
}

/**
 * Store the levels of a run, removing the key for the home level alone.
 * @param {Run} run - The run to change.
 * @param {string[] | 'all' | undefined} levels - The levels from `readRunLevels`.
 * @returns {void}
 */
function putRunLevels(run, levels) {
   if (levels === undefined) {
      delete run.levels;
   } else {
      run.levels = levels;
   }
}

/**
 * Check an opening kind against a run kind.
 * @param {RunKind} runKind - The kind of the run that holds the opening.
 * @param {unknown} kind - The kind an op asked for.
 * @returns {void}
 * @throws {MarkupError} KIND_INVALID.
 */
function checkOpeningKind(runKind, kind) {
   if (!OPENING_KINDS_BY_RUN[runKind].includes(kind)) {
      fail('KIND_INVALID', `a ${runKind} takes the opening kinds ${OPENING_KINDS_BY_RUN[runKind].join(', ')}`);
   }
}

/**
 * Re-project every opening of a run from its old end positions onto the run's new points.
 * @param {Run} run - The run, already holding its new points.
 * @param {number[]} oldPoints - The points before the change.
 * @param {number} gridSize - The space size in px.
 * @returns {void}
 * @throws {MarkupError} OPENING_DISPLACED, or OPENING_OVERLAP when two openings no longer keep apart.
 */
function reprojectOpenings(run, oldPoints, gridSize) {
   for (const opening of run.openings) {
      /** @type {{ x: number, y: number }} The old start position. */
      const a = pointAtOffset(oldPoints, opening.from);
      /** @type {{ x: number, y: number }} The old end position. */
      const b = pointAtOffset(oldPoints, opening.to);
      /** @type {{ offset: number, distance: number }} The new start. */
      const pa = projectOnPolyline(run.points, a.x, a.y);
      /** @type {{ offset: number, distance: number }} The new end. */
      const pb = projectOnPolyline(run.points, b.x, b.y);
      if (
         pa.distance > gridSize / 2 ||
         pb.distance > gridSize / 2 ||
         round1(pb.offset) - round1(pa.offset) < OPENING_MIN_LENGTH
      ) {
         fail('OPENING_DISPLACED', `the change moves opening ${opening.id} more than half a space`);
      }
      opening.from = round1(pa.offset);
      opening.to = round1(pb.offset);
   }
   for (let i = 1; i < run.openings.length; i++) {
      if (run.openings[i].from < run.openings[i - 1].to) {
         fail(
            'OPENING_OVERLAP',
            `the change makes openings ${run.openings[i - 1].id} and ${run.openings[i].id} overlap`,
         );
      }
   }
}

/**
 * Create a run in the draft.
 * @param {Draft} draft - The draft that receives the run.
 * @param {RunKind} kind - The kind of the new run.
 * @param {number[]} points - The integer points.
 * @param {Opening[]} openings - The openings the run starts with.
 * @param {string[] | 'all' | undefined} levels - The run's levels, undefined for the home level alone.
 * @returns {Run} The new run, already in the draft.
 */
function addRun(draft, kind, points, openings, levels) {
   /** @type {Run} The run being added. */
   const run = {
      id: `r${draft.nextRun}`,
      kind,
      points,
      openings,
   };
   putRunLevels(run, levels);
   draft.nextRun += 1;
   draft.runs.push(run);
   return run;
}

/**
 * Apply `add`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @param {EditBounds} bounds - The canvas bounds.
 * @returns {string[]} The created ids.
 */
function opAdd(draft, op, bounds) {
   /** @type {string} The run kind. */
   const kind = op.kind ?? 'wall';
   if (!Object.hasOwn(OPENING_KINDS_BY_RUN, kind)) {
      fail('KIND_INVALID', 'kind must be wall, fence or curtain');
   }
   /** @type {number[]} The rounded points. */
   const points = readPoints(op.points, 4, bounds);
   /** @type {string[] | 'all' | undefined} The run's levels. */
   const levels = op.levels === undefined ? undefined : readRunLevels(op.levels, bounds);
   return [addRun(draft, kind, points, [], levels).id];
}

/**
 * Apply `delete`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @returns {string[]} The created ids, none.
 */
function opDelete(draft, op) {
   /** @type {number} The index of a run with this id. */
   const runIndex = draft.runs.findIndex((run) => run.id === op.id);
   if (runIndex >= 0) {
      draft.runs.splice(runIndex, 1);
      return [];
   }
   /** @type {{ run: Run, opening: Opening } | undefined} The opening and its run. */
   const found = findOpening(draft, op.id);
   if (found) {
      found.run.openings.splice(found.run.openings.indexOf(found.opening), 1);
      return [];
   }
   /** @type {Link | undefined} The link with this id. */
   const link = findLink(draft, op.id);
   if (!link) {
      fail('ID_UNKNOWN', `no run, opening or link ${String(op.id)}`);
   }
   draft.links.splice(draft.links.indexOf(link), 1);
   return [];
}

/**
 * Apply `move` or `insert`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @param {EditBounds} bounds - The canvas bounds.
 * @param {boolean} insert - True for `insert`, false for `move`.
 * @returns {string[]} The created ids, none.
 */
function opMoveOrInsert(draft, op, bounds, insert) {
   /** @type {Run | undefined} The run the op changes, if the id names a run. */
   const run = draft.runs.find((candidate) => candidate.id === op.id);
   if (!run) {
      /** @type {Link | undefined} The link the op changes. */
      const link = findLink(draft, op.id);
      if (!link) {
         fail('ID_UNKNOWN', `no run or link ${String(op.id)}`);
      }
      return moveOrInsertLinkPoint(link, op, bounds, insert);
   }
   /** @type {number} The point count. */
   const count = run.points.length / 2;
   /** @type {number} The index. */
   const at = readIndex(op.at, 0, insert ? count : count - 1);
   /** @type {number[]} The new point. */
   const point = readPoints(op.points, 2, bounds, 2);
   /** @type {number[]} The points before the change. */
   const oldPoints = run.points.slice();
   run.points.splice(at * 2, insert ? 0 : 2, point[0], point[1]);
   reprojectOpenings(run, oldPoints, bounds.gridSize);
   return [];
}

/**
 * Apply `split`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @returns {string[]} The created ids.
 */
function opSplit(draft, op) {
   /** @type {Run} The run the op changes. */
   const run = getRun(draft, op.id);
   /** @type {number} The point count. */
   const count = run.points.length / 2;
   /** @type {number} The index of the shared point. */
   const at = readIndex(op.at, 1, count - 2);
   /** @type {number[]} The points the run keeps. */
   const keptPoints = run.points.slice(0, at * 2 + 2);
   /** @type {number} The offset of the cut, rounded like every opening offset so both halves agree on it. */
   const cut = round1(polylineLength(keptPoints));
   if (run.openings.some((opening) => opening.from < cut && opening.to > cut)) {
      fail('SPLIT_THROUGH_OPENING', 'the cut falls inside an opening; delete the opening or pick another point');
   }
   /** @type {Opening[]} The openings that move to the new run, offsets reduced. */
   const moved = run.openings
      .filter((opening) => opening.from >= cut)
      .map((opening) => ({
         ...opening,
         from: round1(opening.from - cut),
         to: round1(opening.to - cut),
      }));
   /** @type {number[]} The points of the new run. */
   const newPoints = run.points.slice(at * 2);
   run.openings = run.openings.filter((opening) => opening.to <= cut);
   run.points = keptPoints;
   /** @type {Run} The new run. */
   const added = addRun(draft, run.kind, newPoints, moved, run.levels);
   draft.runs.splice(draft.runs.indexOf(added), 1);
   draft.runs.splice(draft.runs.indexOf(run) + 1, 0, added);
   return [added.id];
}

/**
 * Reverse a run's direction, keeping its scene geometry and the openings' scene positions.
 * @param {Run} run - The run to reverse.
 * @returns {Run} A reversed copy.
 */
function reverseRun(run) {
   /** @type {number} The run length. */
   const length = polylineLength(run.points);
   /** @type {number[]} The reversed points. */
   const points = [];
   for (let i = run.points.length - 2; i >= 0; i -= 2) {
      points.push(run.points[i], run.points[i + 1]);
   }
   return {
      ...run,
      points,
      openings: run.openings
         .map((opening) => ({
            ...opening,
            from: round1(length - opening.to),
            to: round1(length - opening.from),
         }))
         .reverse(),
   };
}

/**
 * Apply `join`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @returns {string[]} The created ids, none.
 */
function opJoin(draft, op) {
   /** @type {Run} The run that survives. */
   const a = getRun(draft, op.id);
   if (op.with === op.id) {
      fail('ID_UNKNOWN', 'with must name a different run');
   }
   /** @type {Run} The run that is absorbed. */
   const b = getRun(draft, op.with);
   if (a.kind !== b.kind) {
      fail('KIND_MISMATCH', `cannot join a ${a.kind} with a ${b.kind}`);
   }
   /**
    * Measure the distance between an end of one run and an end of another.
    * @param {Run} first - The run whose last point is used.
    * @param {Run} second - The run whose first point is used.
    * @returns {number} The distance.
    */
   const gap = (first, second) =>
      Math.hypot(
         first.points[first.points.length - 2] - second.points[0],
         first.points[first.points.length - 1] - second.points[1],
      );
   /** @type {Run} The reversed surviving run. */
   const aBack = reverseRun(a);
   /** @type {Run} The reversed absorbed run. */
   const bBack = reverseRun(b);
   // The orderings that need no reversal come first, so a tie keeps the runs' directions.
   /** @type {{ first: Run, second: Run }[]} The four ways to line the nearest ends up. */
   const pairs = [
      {
         first: a,
         second: b,
      },
      {
         first: b,
         second: a,
      },
      {
         first: a,
         second: bBack,
      },
      {
         first: aBack,
         second: b,
      },
   ];
   /** @type {{ first: Run, second: Run }} The pair with the closest ends. */
   let best = pairs[0];
   for (const pair of pairs) {
      if (gap(pair.first, pair.second) < gap(best.first, best.second)) {
         best = pair;
      }
   }
   /** @type {number} The distance between the joined ends. */
   const distance = gap(best.first, best.second);
   /** @type {number} The offset where the second run starts. */
   const shift = polylineLength(best.first.points) + (distance >= JOIN_GAP_MIN ? distance : 0);
   a.points = best.first.points.concat(distance >= JOIN_GAP_MIN ? best.second.points : best.second.points.slice(2));
   a.openings = best.first.openings.concat(
      best.second.openings.map((opening) => ({
         ...opening,
         from: round1(opening.from + shift),
         to: round1(opening.to + shift),
      })),
   );
   draft.runs.splice(draft.runs.indexOf(b), 1);
   return [];
}

/**
 * Check the window-only fields of a `set` and copy them onto an opening.
 * @param {Opening} opening - The opening, already holding its new kind.
 * @param {EditOp} op - The edit operation with its fields.
 * @param {EditBounds} bounds - The canvas bounds.
 * @returns {void}
 * @throws {MarkupError} FIELD_INVALID or POINT_OUTSIDE.
 */
function setWindowFields(opening, op, bounds) {
   /** @type {boolean} Whether the op carries a window-only field. */
   const given = op.style !== undefined || op.spaces !== undefined || op.inside !== undefined;
   if (!given) {
      return;
   }
   if (opening.kind !== 'window') {
      fail('FIELD_INVALID', 'style, spaces and inside apply to windows only');
   }
   if (op.style !== undefined) {
      if (!WINDOW_STYLES.includes(op.style)) {
         fail('FIELD_INVALID', 'style must be clear or closeup');
      }
      opening.style = op.style;
   }
   if (op.spaces !== undefined) {
      if (!isNumber(op.spaces) || op.spaces < SPACES_MIN || op.spaces > SPACES_MAX) {
         fail('FIELD_INVALID', `spaces must be a number from ${SPACES_MIN} to ${SPACES_MAX}`);
      }
      opening.spaces = op.spaces;
   }
   if (op.inside !== undefined) {
      if (!Array.isArray(op.inside) || op.inside.length !== 2 || !op.inside.every(isNumber)) {
         fail('FIELD_INVALID', 'inside must be one scene point [x, y]');
      }
      /** @type {number[]} The rounded point. */
      const inside = readPoints(op.inside, 2, bounds, 2);
      opening.inside = [
         inside[0],
         inside[1],
      ];
   }
}

/**
 * Apply `set`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @param {EditBounds} bounds - The canvas bounds.
 * @returns {string[]} The created ids, none.
 */
function opSet(draft, op, bounds) {
   /** @type {Run | undefined} The run with this id. */
   const run = draft.runs.find((candidate) => candidate.id === op.id);
   if (run) {
      if (
         op.style !== undefined ||
         op.spaces !== undefined ||
         op.inside !== undefined ||
         (op.kind === undefined && op.levels === undefined)
      ) {
         fail('FIELD_INVALID', 'a run takes only kind and levels');
      }
      if (op.kind !== undefined) {
         if (!Object.hasOwn(OPENING_KINDS_BY_RUN, op.kind)) {
            fail('KIND_INVALID', 'kind must be wall, fence or curtain');
         }
         for (const opening of run.openings) {
            checkOpeningKind(op.kind, opening.kind);
         }
         run.kind = op.kind;
      }
      if (op.levels !== undefined) {
         putRunLevels(run, readRunLevels(op.levels, bounds));
      }
      return [];
   }
   /** @type {{ run: Run, opening: Opening } | undefined} The opening and its run. */
   const found = findOpening(draft, op.id);
   if (!found) {
      /** @type {Link | undefined} The link with this id. */
      const link = findLink(draft, op.id);
      if (!link) {
         fail('ID_UNKNOWN', `no run, opening or link ${String(op.id)}`);
      }
      return setLink(link, op);
   }
   /** @type {Opening} The existing opening that the op changes. */
   const opening = found.opening;
   if (op.levels !== undefined) {
      fail('FIELD_INVALID', 'an opening has no levels');
   }
   if (op.kind === undefined && op.style === undefined && op.spaces === undefined && op.inside === undefined) {
      fail('FIELD_INVALID', 'set needs kind, style, spaces or inside');
   }
   if (op.kind !== undefined) {
      checkOpeningKind(found.run.kind, op.kind);
      opening.kind = op.kind;
      if (op.kind !== 'window') {
         delete opening.style;
         delete opening.spaces;
         delete opening.inside;
      }
   }
   setWindowFields(opening, op, bounds);
   return [];
}

/**
 * Apply `opening`.
 * @param {Draft} draft - The draft to change.
 * @param {EditOp} op - The edit operation with its fields.
 * @param {EditBounds} bounds - The canvas bounds.
 * @returns {string[]} The created ids.
 */
function opOpening(draft, op, bounds) {
   /** @type {Run} The run the op changes. */
   const run = getRun(draft, op.id);
   /** @type {number[]} The two end points of the opening. */
   const ends = readPoints(op.points, 4, bounds, 4);
   /** @type {string} The opening kind. */
   const kind = op.kind ?? 'unknown';
   checkOpeningKind(run.kind, kind);
   /** @type {{ offset: number, distance: number }} The projection of the first end. */
   const a = projectOnPolyline(run.points, ends[0], ends[1]);
   /** @type {{ offset: number, distance: number }} The projection of the second end. */
   const b = projectOnPolyline(run.points, ends[2], ends[3]);
   if (a.distance > bounds.gridSize / 2 || b.distance > bounds.gridSize / 2) {
      fail('OPENING_OFF_RUN', 'an end of the opening is more than half a space from the run');
   }
   /** @type {number} The start offset. */
   const from = round1(Math.min(a.offset, b.offset));
   /** @type {number} The end offset. */
   const to = round1(Math.max(a.offset, b.offset));
   if (to - from < OPENING_MIN_LENGTH) {
      fail('POINTS_INVALID', `the opening must be at least ${OPENING_MIN_LENGTH} px long`);
   }
   if (run.openings.some((other) => from < other.to && to > other.from)) {
      fail('OPENING_OVERLAP', 'the opening overlaps another opening of the run');
   }
   /** @type {Opening} The new opening. */
   const opening = {
      id: `o${draft.nextOpening}`,
      from,
      to,
      kind,
   };
   setWindowFields(opening, op, bounds);
   draft.nextOpening += 1;
   run.openings.push(opening);
   run.openings.sort((x, y) => x.from - y.from);
   return [opening.id];
}

/**
 * Apply a list of edit operations in order to a copy of a draft. The first failing op throws and the given draft
 * stays unchanged.
 * @param {Draft} draft - The draft; never changed.
 * @param {EditOp[]} ops - The operations.
 * @param {EditBounds} bounds - The canvas size and space size.
 * @returns {{ draft: Draft, created: string[] }} The new draft and the ids it created, in op order.
 * @throws {MarkupError} The refusal of the first failing op, its text starting with `ops[<index>]`.
 */
export function applyEdits(draft, ops, bounds) {
   /** @type {Draft} The working copy. */
   const next = structuredClone(draft);
   /** @type {string[]} The created ids. */
   const created = [];
   ops.forEach((op, index) => {
      try {
         for (const field of Object.keys(op)) {
            if (!OP_FIELDS.includes(field)) {
               fail('FIELD_INVALID', `unknown field ${field}`);
            }
         }
         switch (op.op) {
            case 'add':
               created.push(...opAdd(next, op, bounds));
               break;
            case 'delete':
               created.push(...opDelete(next, op));
               break;
            case 'move':
               created.push(...opMoveOrInsert(next, op, bounds, false));
               break;
            case 'insert':
               created.push(...opMoveOrInsert(next, op, bounds, true));
               break;
            case 'split':
               created.push(...opSplit(next, op));
               break;
            case 'join':
               created.push(...opJoin(next, op));
               break;
            case 'set':
               created.push(...opSet(next, op, bounds));
               break;
            case 'opening':
               created.push(...opOpening(next, op, bounds));
               break;
            case 'link':
               created.push(...opLink(next, op, bounds));
               break;
            default:
               fail('OP_INVALID', `unknown op ${String(op.op)}`);
         }
      } catch (error) {
         if (error instanceof MarkupError) {
            throw new MarkupError(error.code, `ops[${index}] ${error.message.slice(error.code.length + 2)}`);
         }
         throw error;
      }
   });
   return {
      draft: next,
      created,
   };
}
