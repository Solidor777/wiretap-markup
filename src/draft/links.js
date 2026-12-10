import { fail, readIndex, readLevelList, readPoints } from '~/draft/opInput.js';

/** @typedef {'stairs' | 'ladder'} LinkKind */
/**
 * @typedef {object} Link - An area where tokens change level, committed as a region.
 * @property {string} id - `k<n>`.
 * @property {number[]} points - The polygon: integer scene coordinates, at least three points.
 * @property {string[]} levels - The ids of the levels the link joins.
 * @property {LinkKind} kind - Stairs are walked, ladders are climbed.
 */

/** @type {LinkKind[]} The link kinds; the first is the default. */
export const LINK_KINDS = [
   'stairs',
   'ladder',
];

/**
 * Check a link kind.
 * @param {unknown} kind - The kind an op asked for.
 * @returns {LinkKind} The checked kind, unchanged.
 * @throws {MarkupError} KIND_INVALID.
 */
function readLinkKind(kind) {
   if (!LINK_KINDS.includes(kind)) {
      fail('KIND_INVALID', `a link kind is ${LINK_KINDS.join(' or ')}`);
   }
   return kind;
}

/**
 * Find a link by id.
 * @param {import('~/draft/model.js').Draft} draft - The draft to search.
 * @param {unknown} id - The id an op named; any type, since agents send it.
 * @returns {Link | undefined} The link, or undefined.
 */
export function findLink(draft, id) {
   return draft.links.find((candidate) => candidate.id === id);
}

/**
 * Apply `link`: a new link from a polygon of 6 or more numbers, its levels and its kind (stairs by default).
 * @param {import('~/draft/model.js').Draft} draft - The draft to change.
 * @param {import('~/draft/model.js').EditOp} op - The edit operation with its fields.
 * @param {import('~/draft/opInput.js').EditBounds} bounds - The canvas bounds.
 * @returns {string[]} The created ids.
 * @throws {MarkupError} POINTS_INVALID, POINT_OUTSIDE, LEVELS_INVALID or KIND_INVALID.
 */
export function opLink(draft, op, bounds) {
   /** @type {Link} The new link. */
   const link = {
      id: `k${draft.nextLink}`,
      points: readPoints(op.points, 6, bounds),
      levels: readLevelList(op.levels),
      kind: readLinkKind(op.kind ?? LINK_KINDS[0]),
   };
   draft.nextLink += 1;
   draft.links.push(link);
   return [link.id];
}

/**
 * Apply `move` or `insert` to a link: replace point `at`, or insert a point before it.
 * @param {Link} link - The link to change.
 * @param {import('~/draft/model.js').EditOp} op - The edit operation with its fields.
 * @param {import('~/draft/opInput.js').EditBounds} bounds - The canvas bounds.
 * @param {boolean} insert - True for `insert`, false for `move`.
 * @returns {string[]} The created ids, none.
 * @throws {MarkupError} INDEX_INVALID, POINTS_INVALID or POINT_OUTSIDE.
 */
export function moveOrInsertLinkPoint(link, op, bounds, insert) {
   /** @type {number} The point count. */
   const count = link.points.length / 2;
   /** @type {number} The index. */
   const at = readIndex(op.at, 0, insert ? count : count - 1);
   /** @type {number[]} The new point. */
   const point = readPoints(op.points, 2, bounds, 2);
   link.points.splice(at * 2, insert ? 0 : 2, point[0], point[1]);
   return [];
}

/**
 * Apply `set` to a link: its kind, its levels or both.
 * @param {Link} link - The link to change.
 * @param {import('~/draft/model.js').EditOp} op - The edit operation with its fields.
 * @returns {string[]} The created ids, none.
 * @throws {MarkupError} FIELD_INVALID, KIND_INVALID or LEVELS_INVALID.
 */
export function setLink(link, op) {
   if (
      op.style !== undefined ||
      op.spaces !== undefined ||
      op.inside !== undefined ||
      (op.kind === undefined && op.levels === undefined)
   ) {
      fail('FIELD_INVALID', 'a link takes only kind and levels');
   }
   if (op.kind !== undefined) {
      link.kind = readLinkKind(op.kind);
   }
   if (op.levels !== undefined) {
      link.levels = readLevelList(op.levels);
   }
   return [];
}
