/**
 * Polyline arithmetic on flat number arrays `[x0, y0, x1, y1, ...]`. Offsets are arc lengths from the first point.
 * Projection onto a segment is the standard clamped dot-product projection (Ericson, "Real-Time Collision Detection",
 * 2004, section 5.1.2).
 */

/**
 * Measure the length of a polyline.
 * @param {number[]} points - The flat point list.
 * @returns {number} The summed segment lengths.
 */
export function polylineLength(points) {
   /** @type {number} The running length. */
   let total = 0;
   for (let i = 2; i < points.length; i += 2) {
      total += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
   }
   return total;
}

/**
 * Find the nearest point on a polyline to a position.
 * @param {number[]} points - The flat point list, at least two points.
 * @param {number} x - The x of the position.
 * @param {number} y - The y of the position.
 * @returns {{ offset: number, distance: number, x: number, y: number }} The nearest point, its arc-length offset
 * from the first point and its distance from the position. The earliest segment wins a tie.
 */
export function projectOnPolyline(points, x, y) {
   /** @type {{ offset: number, distance: number, x: number, y: number }} The best projection so far. */
   let best = {
      offset: 0,
      distance: Infinity,
      x: points[0],
      y: points[1],
   };
   /** @type {number} The length of the segments before the current one. */
   let before = 0;
   for (let i = 2; i < points.length; i += 2) {
      /** @type {number} The segment start x. */
      const ax = points[i - 2];
      /** @type {number} The segment start y. */
      const ay = points[i - 1];
      /** @type {number} The segment x extent. */
      const dx = points[i] - ax;
      /** @type {number} The segment y extent. */
      const dy = points[i + 1] - ay;
      /** @type {number} The squared segment length. */
      const squared = dx * dx + dy * dy;
      /** @type {number} The clamped position along the segment, 0 to 1. */
      const t = squared === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / squared));
      /** @type {number} The projected x. */
      const px = ax + t * dx;
      /** @type {number} The projected y. */
      const py = ay + t * dy;
      /** @type {number} The distance from the position to the projection. */
      const distance = Math.hypot(x - px, y - py);
      if (distance < best.distance) {
         best = {
            offset: before + t * Math.sqrt(squared),
            distance,
            x: px,
            y: py,
         };
      }
      before += Math.sqrt(squared);
   }
   return best;
}

/**
 * Find the point at an arc-length offset.
 * @param {number[]} points - The flat point list, at least two points.
 * @param {number} offset - The offset from the first point, clamped to the polyline length.
 * @returns {{ x: number, y: number }} The point on the polyline at that offset.
 */
export function pointAtOffset(points, offset) {
   /** @type {number} The offset still to walk. */
   let remaining = Math.max(0, offset);
   for (let i = 2; i < points.length; i += 2) {
      /** @type {number} The segment length. */
      const length = Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
      if (remaining <= length && length > 0) {
         /** @type {number} The position along the segment, 0 to 1. */
         const t = remaining / length;
         return {
            x: points[i - 2] + t * (points[i] - points[i - 2]),
            y: points[i - 1] + t * (points[i + 1] - points[i - 1]),
         };
      }
      remaining -= length;
   }
   return {
      x: points[points.length - 2],
      y: points[points.length - 1],
   };
}

/**
 * Cut the sub-polyline between two offsets.
 * @param {number[]} points - The flat point list, at least two points.
 * @param {number} from - The start offset.
 * @param {number} to - The end offset; at least `from`.
 * @returns {number[]} The flat point list from `from` to `to`, with the original vertices in between.
 */
export function slicePolyline(points, from, to) {
   /** @type {{ x: number, y: number }} The start point. */
   const start = pointAtOffset(points, from);
   /** @type {number[]} The sliced points. */
   const result = [
      start.x,
      start.y,
   ];
   /** @type {number} The offset of the current vertex. */
   let offset = 0;
   for (let i = 2; i < points.length; i += 2) {
      offset += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
      if (offset > from && offset < to) {
         result.push(points[i], points[i + 1]);
      }
   }
   /** @type {{ x: number, y: number }} The end point. */
   const end = pointAtOffset(points, to);
   result.push(end.x, end.y);
   return result;
}
