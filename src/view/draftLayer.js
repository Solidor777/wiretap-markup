import { pointAtOffset, polylineLength, slicePolyline } from '~/draft/geometry.js';
import { KIND_COLORS } from '~/view/walls.js';

/** @type {number} The line width of a run or a link outline, in image px. */
const RUN_WIDTH = 3;

/** @type {number} The line width of an opening, wider than its run so it shows on top, in image px. */
const OPENING_WIDTH = 5;

/**
 * @typedef {object} ViewTransform
 * @property {(x: number, y: number) => [number, number]} toImage - Maps a scene point to image px.
 * @property {number[]} region - The scene region shown, `[x, y, w, h]`.
 * @property {number} scale - Image px per scene px.
 */

/**
 * Draw a label on a white box centred on a point.
 * @param {CanvasRenderingContext2D} pen - The drawing context.
 * @param {string} text - The label text drawn in the box.
 * @param {number} x - The centre x in image px.
 * @param {number} y - The centre y in image px.
 * @returns {void}
 */
function drawLabel(pen, text, x, y) {
   pen.font = 'bold 11px sans-serif';
   pen.textAlign = 'center';
   pen.textBaseline = 'middle';
   /** @type {number} The box width: the text plus 2 px each side. */
   const width = pen.measureText(text).width + 4;
   pen.fillStyle = '#ffffff';
   pen.fillRect(x - width / 2, y - 7, width, 14);
   pen.fillStyle = '#000000';
   pen.fillText(text, x, y);
}

/**
 * Stroke a polyline, or a closed outline when `close` is true.
 * @param {CanvasRenderingContext2D} pen - The drawing context.
 * @param {number[]} points - The flat scene points.
 * @param {ViewTransform} transform - Maps scene points to image px.
 * @param {boolean} [close] - Whether the last point joins the first.
 * @returns {void}
 */
function strokePath(pen, points, transform, close = false) {
   pen.beginPath();
   for (let i = 0; i < points.length; i += 2) {
      /** @type {[number, number]} The image point. */
      const [x, y] = transform.toImage(points[i], points[i + 1]);
      if (i === 0) {
         pen.moveTo(x, y);
      } else {
         pen.lineTo(x, y);
      }
   }
   if (close) {
      pen.closePath();
   }
   pen.stroke();
}

/**
 * Find the mean of a polygon's points.
 * @param {number[]} points - The flat scene points.
 * @returns {{ x: number, y: number }} The mean point in scene px.
 */
function meanPoint(points) {
   /** @type {number} The number of points. */
   const count = points.length / 2;
   /** @type {number} The sum of the x values. */
   let sumX = 0;
   /** @type {number} The sum of the y values. */
   let sumY = 0;
   for (let i = 0; i < points.length; i += 2) {
      sumX += points[i];
      sumY += points[i + 1];
   }
   return {
      x: sumX / count,
      y: sumY / count,
   };
}

/**
 * Paint a draft on a view as Wiretap's core view `draw` hook: runs, openings over their spans, links as closed
 * outlines, then the id labels on top. Every point goes through `transform.toImage`, because the core view may render
 * up to six times, each smaller.
 * @param {CanvasRenderingContext2D} pen - The drawing context of the view.
 * @param {ViewTransform} transform - The core view's scene-to-image transform.
 * @param {import('~/draft/model.js').Draft | undefined} draft - The level's stored draft; undefined draws nothing.
 * @returns {void}
 */
export function drawDraft(pen, transform, draft) {
   if (draft === undefined) {
      return;
   }
   for (const run of draft.runs) {
      pen.strokeStyle = KIND_COLORS[run.kind];
      pen.lineWidth = RUN_WIDTH;
      strokePath(pen, run.points, transform);
      pen.lineWidth = OPENING_WIDTH;
      for (const opening of run.openings) {
         pen.strokeStyle = KIND_COLORS[opening.kind];
         strokePath(pen, slicePolyline(run.points, opening.from, opening.to), transform);
      }
   }
   pen.strokeStyle = KIND_COLORS.link;
   pen.lineWidth = RUN_WIDTH;
   for (const link of draft.links) {
      strokePath(pen, link.points, transform, true);
   }
   for (const run of draft.runs) {
      /** @type {{ x: number, y: number }} The middle of the run. */
      const middle = pointAtOffset(run.points, polylineLength(run.points) / 2);
      drawLabel(pen, run.id, ...transform.toImage(middle.x, middle.y));
      for (const opening of run.openings) {
         /** @type {{ x: number, y: number }} The middle of the opening. */
         const spot = pointAtOffset(run.points, (opening.from + opening.to) / 2);
         drawLabel(pen, opening.id, ...transform.toImage(spot.x, spot.y));
      }
   }
   for (const link of draft.links) {
      /** @type {{ x: number, y: number }} The mean of the link's points. */
      const centre = meanPoint(link.points);
      drawLabel(pen, link.id, ...transform.toImage(centre.x, centre.y));
   }
}
