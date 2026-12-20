import { pointAtOffset, polylineLength, projectOnPolyline, slicePolyline } from '~/draft/geometry.js';
import { blockSegment, cellAt, components, createRaster } from '~/check/raster.js';
import { linkRows, sharedRows } from '~/check/levelChecks.js';

/** @typedef {(string | number)[]} IssueRow */
/**
 * @typedef {object} CheckReport
 * @property {IssueRow[]} issues - At most `ISSUE_ROWS_MAX` rows, in the order unknown, loose, unhosted, sealed, leak,
 * inside, link-levels, link-wall, shared.
 * @property {Record<string, number>} counts - The number of rows of each kind found, left-out rows included.
 * @property {number} insideSet - The windows that received an `inside` point.
 * @property {boolean} more - True when rows were left out.
 */

/** @type {number} The most rows a report holds. */
export const ISSUE_ROWS_MAX = 40;
/** @type {number} The smallest weld distance in scene px. */
const WELD_MIN = 4;
/** @type {number} The weld distance as a share of the space size: an eighth. */
const WELD_PER_SPACE = 8;
/** @type {number} How far from a door or window, in cells, the two side samples lie. */
const SAMPLE_CELLS = 1.5;
/** @type {number} The decimal factor that rounds an area to one place. */
const AREA_PRECISION = 10;
/** @type {string[]} The row kinds, in report order. */
const ROW_KINDS = [
   'unknown',
   'loose',
   'unhosted',
   'sealed',
   'leak',
   'inside',
   'link-levels',
   'link-wall',
   'shared',
];
/** @type {string[]} The opening kinds that block movement when shut. */
const SHUT_BLOCKERS = [
   'door',
   'secret',
   'window',
];

/**
 * @typedef {object} RunEnd
 * @property {import('~/draft/model.js').Run} run - The run that owns this end; its points hold the end's coordinates.
 * @property {boolean} start - True for the run's first point, false for its last.
 * @property {number} x - The end's scene x.
 * @property {number} y - The end's scene y.
 * @property {boolean} loose - Whether nothing else meets the end.
 */

/**
 * Tell whether a point lies within a distance of the scene rectangle's edge.
 * @param {{ x: number, y: number, width: number, height: number }} rect - The scene rectangle.
 * @param {number} x - The point's x.
 * @param {number} y - The point's y.
 * @param {number} distance - The distance in scene px.
 * @returns {boolean} True when the point is within the distance of any of the four edges.
 */
function nearRectEdge(rect, x, y, distance) {
   return (
      Math.abs(x - rect.x) <= distance ||
      Math.abs(x - (rect.x + rect.width)) <= distance ||
      Math.abs(y - rect.y) <= distance ||
      Math.abs(y - (rect.y + rect.height)) <= distance
   );
}

/**
 * Find the ends of the runs that nothing meets. An end is met by a point or segment of another run, by its own run
 * further along (a closed outline, or a run that closes on its own middle), or by the scene rectangle's edge, each
 * within the weld distance. The stretch of the own run within two weld distances of the end does not count, so an end
 * never meets its own neighbouring segment.
 * @param {import('~/draft/model.js').Draft} draft - The draft whose run ends are examined.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved target.
 * @param {number} weld - The weld distance in scene px.
 * @returns {RunEnd[]} Every run end, in run order, start before end, with its `loose` flag.
 */
function findEnds(draft, target, weld) {
   /** @type {number[][]} Each run's bounding box [left, top, right, bottom], grown by the weld distance. */
   const boxes = draft.runs.map((run) => {
      /** @type {number[]} The box so far. */
      const box = [
         Infinity,
         Infinity,
         -Infinity,
         -Infinity,
      ];
      for (let i = 0; i < run.points.length; i += 2) {
         box[0] = Math.min(box[0], run.points[i]);
         box[1] = Math.min(box[1], run.points[i + 1]);
         box[2] = Math.max(box[2], run.points[i]);
         box[3] = Math.max(box[3], run.points[i + 1]);
      }
      return [
         box[0] - weld,
         box[1] - weld,
         box[2] + weld,
         box[3] + weld,
      ];
   });
   /** @type {RunEnd[]} Every run end found so far, appended in run order. */
   const ends = [];
   for (const run of draft.runs) {
      /** @type {number} The index of the last coordinate pair. */
      const last = run.points.length - 2;
      /** @type {number} The run's length. */
      const length = polylineLength(run.points);
      for (const start of [
         true,
         false,
      ]) {
         /** @type {number} The end's x. */
         const x = run.points[start ? 0 : last];
         /** @type {number} The end's y. */
         const y = run.points[start ? 1 : last + 1];
         /** @type {boolean} Whether anything meets this end. */
         let met = nearRectEdge(target.rect, x, y, weld);
         if (!met && length > 2 * weld) {
            /** @type {number[]} The own run without the stretch next to this end. */
            const far = start
               ? slicePolyline(run.points, 2 * weld, length)
               : slicePolyline(run.points, 0, length - 2 * weld);
            met = projectOnPolyline(far, x, y).distance <= weld;
         }
         for (let index = 0; index < draft.runs.length && !met; index += 1) {
            /** @type {import('~/draft/model.js').Run} The run tested against this end. */
            const other = draft.runs[index];
            /** @type {number[]} The other run's grown bounding box; a point outside it is beyond the weld distance. */
            const box = boxes[index];
            if (
               other !== run &&
               x >= box[0] &&
               x <= box[2] &&
               y >= box[1] &&
               y <= box[3] &&
               projectOnPolyline(other.points, x, y).distance <= weld
            ) {
               met = true;
            }
         }
         ends.push({
            run,
            start,
            x,
            y,
            loose: !met,
         });
      }
   }
   return ends;
}

/**
 * @typedef {object} OpeningExemption
 * @property {number} from - The run offset where the band that leaves the opening's cells open starts; below 0 near a
 * run start.
 * @property {number} to - The run offset where the band ends; past the run length near a run end.
 */

/**
 * Tell whether a run offset lies in an exemption's band. On a closed run the band wraps across the run's start, so
 * an opening next to the seam is left open by the stretch on the other side of the seam too.
 * @param {OpeningExemption} exemption - The band to test.
 * @param {number} offset - The run offset.
 * @param {number} length - The run length.
 * @param {boolean} closed - Whether the run's first and last points meet.
 * @returns {boolean} True when the offset is within the band.
 */
function inBand(exemption, offset, length, closed) {
   if (!closed) {
      return exemption.from <= offset && offset <= exemption.to;
   }
   /** @type {number} The opening's middle offset. */
   const middle = (exemption.from + exemption.to) / 2;
   /** @type {number} The distance along the run from the middle that the band covers on each side. */
   const reach = (exemption.to - exemption.from) / 2;
   /** @type {number} The distance from the middle along the run, reduced to one lap. */
   const distance = Math.abs(offset - middle) % length;
   return Math.min(distance, length - distance) <= reach;
}

/**
 * List the cells a left-open opening must leave open so the cells on both sides of its gap join: the cell at its
 * middle, the cell one cell away across the run on each side, and, when that cell is a diagonal neighbour of the
 * middle cell, the two cells between them, so the passage is 4-connected, and the cell one cell away along the run on
 * each side. The cells across matter where the opening starts at a corner of its run: the other leg of the corner
 * blocks the cell beside the middle cell on the inside, and the room's nearest open cell touches the middle cell only
 * by a corner. The cells along matter where the middle cell is the corner cell itself, which both legs block on the
 * inside: a wall on a cell line blocks the cells right of or below it, so at a corner whose legs both lie on cell lines
 * the cell inside both legs holds the gap's middle, and its two inside neighbours lie on the legs. The cell along the
 * run joins the cells outside and inside that leg past the corner cell.
 * @param {import('~/check/raster.js').Raster} raster - The raster that places the cells.
 * @param {import('~/draft/model.js').Run} run - The run that holds the opening.
 * @param {number} middle - The run offset of the opening's middle.
 * @param {number} half - Half the opening's length.
 * @returns {number[]} The cell indexes inside the raster; a cell may repeat.
 */
function openingCells(raster, run, middle, half) {
   /** @type {{ x: number, y: number }} The opening's middle point. */
   const centre = pointAtOffset(run.points, middle);
   /** @type {number[]} The cells found, the middle cell first. */
   const cells = [cellAt(raster, centre.x, centre.y)];
   /** @type {number} Half the step used to read the run's direction. */
   const step = Math.max(0.5, Math.min(half, raster.cell / 2));
   /** @type {{ x: number, y: number }} The point before the middle. */
   const before = pointAtOffset(run.points, middle - step);
   /** @type {{ x: number, y: number }} The point after the middle. */
   const after = pointAtOffset(run.points, middle + step);
   /** @type {number} The direction's length. */
   const length = Math.hypot(after.x - before.x, after.y - before.y);
   if (length > 0) {
      for (const side of [
         1,
         -1,
      ]) {
         /** @type {number} The x of the point one cell across the run on this side. */
         const x = centre.x - (side * (after.y - before.y) * raster.cell) / length;
         /** @type {number} The y of the point one cell across the run on this side. */
         const y = centre.y + (side * (after.x - before.x) * raster.cell) / length;
         // The cell of (x, centre.y) shares the across cell's column and the middle cell's row, and the cell of
         // (centre.x, y) the reverse: together they are the two cells between a diagonal pair, or repeat the pair.
         cells.push(cellAt(raster, x, y), cellAt(raster, x, centre.y), cellAt(raster, centre.x, y));
      }
      for (const side of [
         1,
         -1,
      ]) {
         cells.push(cellAt(
            raster,
            centre.x + (side * (after.x - before.x) * raster.cell) / length,
            centre.y + (side * (after.y - before.y) * raster.cell) / length,
         ));
      }
   }
   return cells.filter((cell) => cell >= 0);
}

/**
 * Rasterize the movement-blocking pieces of a draft. Wall and fence runs block; curtain runs never do. An opening
 * blocks only when its kind is in `blockingKinds`; every other opening, `unknown` and `gap` included, is left open.
 * The cells of a left-open opening (`openingCells`) are left unblocked only by the part of its own run within
 * `reach` of the opening: half the opening plus two raster cells, which covers the Bresenham end cells of the
 * neighbouring stretches (a cell diagonal is about 1.41 cells) and the other leg of a corner next to the opening. So
 * an opening narrower than two cells still leaves a gap, while another run, or a far part of the same run (a hairpin or
 * a stub crossing the cell), still blocks it. A run whose ends lie within the weld distance is closed, and the band
 * wraps across its start. When the band reaches past an end of the opening's run, every other run with an end within
 * the weld distance of that end gets a band over its own stretch within the same overshoot of its welded end: a room
 * built from separate welded runs has the other leg of the corner on another run. Leaving those cells open can open a
 * closed room by a cell, which is the safe side. The unit tests show gaps 1 to 30 px wide opening a square room whose
 * walls lie on cell lines, built as one run or four welded runs in either direction, near every corner, with mid-wall
 * gaps sampled; other room shapes and wall positions are not swept.
 * @param {import('~/check/raster.js').Raster} raster - The raster that is changed.
 * @param {import('~/draft/model.js').Draft} draft - The draft whose runs and openings are drawn into the raster.
 * @param {string[]} blockingKinds - The opening kinds that block in this pass.
 * @param {number} weld - The weld distance in scene px: run ends this close meet.
 * @returns {void}
 */
function blockDraft(raster, draft, blockingKinds, weld) {
   /**
    * Block one stretch of a run, leaving each exempt cell open where the segment lies in one of that cell's bands.
    * @param {number[]} points - The run's points.
    * @param {number} from - The start offset.
    * @param {number} to - The end offset.
    * @param {Map<number, OpeningExemption[]>} exemptions - The bands of the run's left-open openings, by the cells
    * they leave open.
    * @param {number} length - The run length.
    * @param {boolean} closed - Whether the run's first and last points meet.
    * @returns {void}
    */
   const blockPiece = (points, from, to, exemptions, length, closed) => {
      if (to <= from) {
         return;
      }
      /** @type {number[]} The stretch's points. */
      const piece = slicePolyline(points, from, to);
      /** @type {number} The run offset of the current segment's start. */
      let start = from;
      for (let i = 2; i < piece.length; i += 2) {
         /** @type {number} The segment's start x. */
         const ax = piece[i - 2];
         /** @type {number} The segment's start y. */
         const ay = piece[i - 1];
         /** @type {number} The segment's x extent. */
         const dx = piece[i] - ax;
         /** @type {number} The segment's y extent. */
         const dy = piece[i + 1] - ay;
         /** @type {number} The segment's length. */
         const span = Math.hypot(dx, dy);
         /** @type {number} The run offset of this segment's start, fixed for the predicate below. */
         const segmentStart = start;
         /**
          * Tell whether this segment leaves a cell open: the cell is an exempt cell and the cell centre, projected on
          * the segment, lies in one of its bands.
          * @param {number} index - The cell index.
          * @param {number} column - The cell column.
          * @param {number} row - The cell row.
          * @returns {boolean} True when the cell stays open.
          */
         const keepOpen = (index, column, row) => {
            /** @type {OpeningExemption[] | undefined} The bands that may leave this cell open. */
            const matching = exemptions.get(index);
            if (!matching) {
               return false;
            }
            /** @type {number} The scene x of the cell centre. */
            const cx = raster.x + (column + 0.5) * raster.cell;
            /** @type {number} The scene y of the cell centre. */
            const cy = raster.y + (row + 0.5) * raster.cell;
            /** @type {number} The projection length of the centre on the segment, clamped to the segment. */
            const along = span === 0 ? 0 : Math.max(0, Math.min(span, ((cx - ax) * dx + (cy - ay) * dy) / span));
            return matching.some((exemption) => inBand(exemption, segmentStart + along, length, closed));
         };
         blockSegment(raster, ax, ay, piece[i], piece[i + 1], exemptions.size > 0 ? keepOpen : undefined);
         start += span;
      }
   };
   /** @type {import('~/draft/model.js').Run[]} The runs that block: every run but the curtains. */
   const runs = draft.runs.filter((run) => run.kind !== 'curtain');
   /** @type {number[]} The length of each blocking run. */
   const lengths = runs.map((run) => polylineLength(run.points));
   /** @type {boolean[]} Whether each blocking run's ends meet within the weld distance, so the run is a loop. */
   const loops = runs.map((run, index) => {
      /** @type {number} The index of the last coordinate pair. */
      const last = run.points.length - 2;
      /** @type {number} The distance between the run's first and last points. */
      const apart = Math.hypot(run.points[last] - run.points[0], run.points[last + 1] - run.points[1]);
      return lengths[index] > 0 && apart <= weld;
   });
   /** @type {Map<number, OpeningExemption[]>[]} Each blocking run's opening bands, by the cells they leave open. */
   const exemptions = runs.map(() => new Map());
   /**
    * Add a band to a run's exemptions for each of the given cells.
    * @param {number} index - The blocking run's index.
    * @param {Set<number>} cells - The cells the band leaves open.
    * @param {OpeningExemption} band - The run offsets, on that run, where the cells stay open.
    * @returns {void}
    */
   const addBand = (index, cells, band) => {
      for (const cell of cells) {
         exemptions[index].set(cell, [
            ...(exemptions[index].get(cell) ?? []),
            band,
         ]);
      }
   };
   /**
    * Give a band to every other blocking run with an end within the weld distance of a point, covering the stretch of
    * that run within `overshoot` of its welded end. This is the other leg of a corner built from separate runs.
    * @param {number} owner - The index of the opening's run, which gets no band here.
    * @param {number} x - The scene x of the opening's run end.
    * @param {number} y - The scene y of the opening's run end.
    * @param {number} overshoot - How far the opening's band reaches past that run end.
    * @param {Set<number>} cells - The opening's cells.
    * @returns {void}
    */
   const addWeldedBands = (owner, x, y, overshoot, cells) => {
      runs.forEach((other, index) => {
         if (index === owner) {
            return;
         }
         /** @type {number} The index of the other run's last coordinate pair. */
         const last = other.points.length - 2;
         if (Math.hypot(other.points[0] - x, other.points[1] - y) <= weld) {
            addBand(index, cells, {
               from: -overshoot,
               to: overshoot,
            });
         }
         if (Math.hypot(other.points[last] - x, other.points[last + 1] - y) <= weld) {
            addBand(index, cells, {
               from: lengths[index] - overshoot,
               to: lengths[index] + overshoot,
            });
         }
      });
   };
   runs.forEach((run, index) => {
      /** @type {number} The index of the last coordinate pair. */
      const last = run.points.length - 2;
      for (const opening of run.openings) {
         if (!blockingKinds.includes(opening.kind)) {
            /** @type {number} The offset of the opening's middle. */
            const middle = (opening.from + opening.to) / 2;
            /** @type {number} Half the opening's length. */
            const half = (opening.to - opening.from) / 2;
            /** @type {number} How far along the run from the middle the cells stay open. */
            const reach = half + 2 * raster.cell;
            /** @type {Set<number>} The cells the opening leaves open. */
            const cells = new Set(openingCells(raster, run, middle, half));
            addBand(index, cells, {
               from: middle - reach,
               to: middle + reach,
            });
            if (middle - reach < 0) {
               addWeldedBands(index, run.points[0], run.points[1], reach - middle, cells);
            }
            if (middle + reach > lengths[index]) {
               addWeldedBands(index, run.points[last], run.points[last + 1], middle + reach - lengths[index], cells);
            }
         }
      }
   });
   runs.forEach((run, index) => {
      /** @type {number} The offset where the unblocked-by-openings stretch starts. */
      let cursor = 0;
      for (const opening of run.openings) {
         blockPiece(run.points, cursor, opening.from, exemptions[index], lengths[index], loops[index]);
         if (blockingKinds.includes(opening.kind)) {
            blockPiece(run.points, opening.from, opening.to, exemptions[index], lengths[index], loops[index]);
         }
         cursor = opening.to;
      }
      blockPiece(run.points, cursor, lengths[index], exemptions[index], lengths[index], loops[index]);
   });
}

/**
 * Pick the two cells on either side of an opening, perpendicular to its run.
 * @param {import('~/draft/model.js').Run} run - The run that holds the opening.
 * @param {import('~/draft/model.js').Opening} opening - The opening whose middle is sampled.
 * @param {import('~/check/raster.js').Raster} raster - The raster that sets the sample distance.
 * @returns {{ cells: number[], points: number[][] } | undefined} The two cell indexes and their centres, or
 * undefined when either lies outside the raster or the run has no direction there.
 */
function sideSamples(run, opening, raster) {
   /** @type {number} The offset of the opening's middle. */
   const middle = (opening.from + opening.to) / 2;
   /** @type {number} Half the step used to read the run's direction. */
   const half = Math.max(0.5, Math.min((opening.to - opening.from) / 2, raster.cell / 2));
   /** @type {{ x: number, y: number }} The point before the middle. */
   const before = pointAtOffset(run.points, middle - half);
   /** @type {{ x: number, y: number }} The point after the middle. */
   const after = pointAtOffset(run.points, middle + half);
   /** @type {number} The direction's length. */
   const length = Math.hypot(after.x - before.x, after.y - before.y);
   if (length === 0) {
      return undefined;
   }
   /** @type {{ x: number, y: number }} The middle point. */
   const centre = pointAtOffset(run.points, middle);
   /** @type {number} The sample distance in scene px. */
   const reach = SAMPLE_CELLS * raster.cell;
   /** @type {number} The unit normal's x. */
   const nx = -(after.y - before.y) / length;
   /** @type {number} The unit normal's y. */
   const ny = (after.x - before.x) / length;
   /** @type {number[][]} The two sample points, one per side. */
   const points = [
      [
         centre.x + nx * reach,
         centre.y + ny * reach,
      ],
      [
         centre.x - nx * reach,
         centre.y - ny * reach,
      ],
   ];
   /** @type {number[]} The two cells. */
   const cells = points.map((point) => cellAt(raster, point[0], point[1]));
   if (cells.some((cell) => cell < 0)) {
      return undefined;
   }
   return {
      cells,
      points,
   };
}

/**
 * Find the centre of a cell in scene px.
 * @param {import('~/check/raster.js').Raster} raster - The raster whose origin and cell side place the cell.
 * @param {number} index - The row-major cell index (row * columns + column).
 * @returns {number[]} The rounded scene point [x, y].
 */
function cellCentre(raster, index) {
   /** @type {number} The cell's column, counted from the raster's left edge. */
   const column = index % raster.columns;
   /** @type {number} The cell's row, counted from the raster's top edge. */
   const row = (index - column) / raster.columns;
   return [
      Math.round(raster.x + (column + 0.5) * raster.cell),
      Math.round(raster.y + (row + 0.5) * raster.cell),
   ];
}

/**
 * List the rooms that stay sealed with every door open: components that miss the raster border, cover at least one
 * square space, and are not the single largest component when that one misses the border too.
 * @param {import('~/check/raster.js').Raster} raster - The raster with doors and secret doors open.
 * @param {number} gridSize - The scene's pixels per space.
 * @returns {IssueRow[]} One `["sealed", x, y, spaces]` row per sealed room, in scan order.
 */
function sealedRows(raster, gridSize) {
   /** @type {{ labels: Int32Array, sizes: number[], touchesBorder: boolean[] }} The components. */
   const found = components(raster);
   /** @type {number} The index of the largest component; -1 when there is none. */
   let largest = -1;
   found.sizes.forEach((size, label) => {
      if (largest < 0 || size > found.sizes[largest]) {
         largest = label;
      }
   });
   /** @type {number} One square space in cells. */
   const spaceCells = (gridSize * gridSize) / (raster.cell * raster.cell);
   /** @type {Set<number>} The components already reported. */
   const seen = new Set();
   /** @type {IssueRow[]} The sealed-room rows collected so far, one per sealed component. */
   const rows = [];
   for (let index = 0; index < found.labels.length; index += 1) {
      /** @type {number} This cell's component. */
      const label = found.labels[index];
      if (label < 0 || seen.has(label)) {
         continue;
      }
      seen.add(label);
      if (
         found.touchesBorder[label] ||
         found.sizes[label] < spaceCells ||
         (label === largest && !found.touchesBorder[largest])
      ) {
         continue;
      }
      /** @type {number[]} A scene point in the room: the centre of its first cell. */
      const point = cellCentre(raster, index);
      rows.push([
         'sealed',
         point[0],
         point[1],
         Math.round((found.sizes[label] / spaceCells) * AREA_PRECISION) / AREA_PRECISION,
      ]);
   }
   return rows;
}

/**
 * Check the doors-shut raster: report doors and windows the room leaks around, and set the inside side of windows
 * that have none.
 * @param {import('~/draft/model.js').Draft} draft - The draft; windows may receive `inside`.
 * @param {import('~/check/raster.js').Raster} raster - The raster with every door, secret door and window shut.
 * @returns {{ leaks: IssueRow[], insides: IssueRow[] }} The leak rows and the inside rows.
 */
function shutRows(draft, raster) {
   /** @type {{ labels: Int32Array, sizes: number[], touchesBorder: boolean[] }} The components. */
   const found = components(raster);
   /** @type {IssueRow[]} The leak rows. */
   const leaks = [];
   /** @type {IssueRow[]} The inside rows. */
   const insides = [];
   for (const run of draft.runs) {
      for (const opening of run.openings) {
         if (!SHUT_BLOCKERS.includes(opening.kind)) {
            continue;
         }
         /** @type {{ cells: number[], points: number[][] } | undefined} The cells on either side. */
         const samples = sideSamples(run, opening, raster);
         if (!samples) {
            continue;
         }
         /** @type {number[]} The two cells' component labels. */
         const labels = samples.cells.map((cell) => found.labels[cell]);
         if (labels[0] >= 0 && labels[0] === labels[1]) {
            leaks.push([
               'leak',
               opening.id,
            ]);
         }
         if (opening.kind !== 'window' || opening.inside) {
            continue;
         }
         /** @type {number[]} The sides that lie in a component that does not touch the border. */
         const enclosed = [
            0,
            1,
         ].filter((side) => labels[side] >= 0 && !found.touchesBorder[labels[side]]);
         if (enclosed.length === 1) {
            /** @type {number[]} The centre of the enclosed side's cell. */
            const point = cellCentre(raster, samples.cells[enclosed[0]]);
            opening.inside = [
               point[0],
               point[1],
            ];
            insides.push([
               'inside',
               opening.id,
               point[0],
               point[1],
            ]);
         }
      }
   }
   return {
      leaks,
      insides,
   };
}

/**
 * Check a draft for likely mistakes, its level links and the runs it shares with other levels' drafts. Sets
 * `inside` on the windows it can place, so the draft is changed.
 * @param {import('~/draft/model.js').Draft} draft - The draft; windows without `inside` may receive it.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved target: its rectangle and space size.
 * @param {import('~/check/levelChecks.js').LevelContext} context - The level context of the link and shared rows.
 * @returns {CheckReport} The rows (at most `ISSUE_ROWS_MAX`), the count of each row kind, the number of inside
 * points set and whether rows were left out.
 */
export function runChecks(draft, target, context) {
   /** @type {number} The weld distance in scene px. */
   const weld = Math.max(WELD_MIN, target.gridSize / WELD_PER_SPACE);
   /** @type {RunEnd[]} The run ends. */
   const ends = findEnds(draft, target, weld);
   /** @type {Record<string, IssueRow[]>} The rows of each kind. */
   const rows = Object.fromEntries(ROW_KINDS.map((kind) => [
      kind,
      [],
   ]));
   for (const run of draft.runs) {
      for (const opening of run.openings) {
         if (opening.kind === 'unknown') {
            rows.unknown.push([
               'unknown',
               opening.id,
            ]);
         }
      }
   }
   for (const end of ends) {
      if (end.loose) {
         rows.loose.push([
            'loose',
            end.run.id,
            Math.round(end.x),
            Math.round(end.y),
         ]);
      }
   }
   draft.runs.forEach((run, index) => {
      /** @type {number} The run's length. */
      const length = polylineLength(run.points);
      // findEnds pushes each run's start, then its end, in run order.
      /** @type {boolean} Whether the run's start is loose. */
      const startLoose = ends[2 * index].loose;
      /** @type {boolean} Whether the run's last point is loose. */
      const endLoose = ends[2 * index + 1].loose;
      for (const opening of run.openings) {
         if ((startLoose && opening.from <= weld) || (endLoose && opening.to >= length - weld)) {
            rows.unhosted.push([
               'unhosted',
               opening.id,
            ]);
         }
      }
   });
   /** @type {import('~/check/raster.js').Raster} The raster with doors and secret doors open. */
   const open = createRaster(target.rect, target.gridSize);
   blockDraft(open, draft, ['window'], weld);
   rows.sealed = sealedRows(open, target.gridSize);
   /** @type {import('~/check/raster.js').Raster} The raster with doors, secret doors and windows shut. */
   const shut = createRaster(target.rect, target.gridSize);
   blockDraft(shut, draft, SHUT_BLOCKERS, weld);
   /** @type {{ leaks: IssueRow[], insides: IssueRow[] }} The rows of the shut pass. */
   const shutResult = shutRows(draft, shut);
   rows.leak = shutResult.leaks;
   rows.inside = shutResult.insides;
   /** @type {{ levels: IssueRow[], walls: IssueRow[] }} The rows of the level links. */
   const links = linkRows(draft, context);
   rows['link-levels'] = links.levels;
   rows['link-wall'] = links.walls;
   rows.shared = sharedRows(draft, context);
   /** @type {IssueRow[]} Every row, in report order. */
   const all = ROW_KINDS.flatMap((kind) => rows[kind]);
   return {
      issues: all.slice(0, ISSUE_ROWS_MAX),
      counts: Object.fromEntries(ROW_KINDS.map((kind) => [
         kind,
         rows[kind].length,
      ])),
      insideSet: rows.inside.length,
      more: all.length > ISSUE_ROWS_MAX,
   };
}
