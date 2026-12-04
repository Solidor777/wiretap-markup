/**
 * Wall runs: straight segments from the traced skeleton are merged into long runs, the gaps between collinear
 * pieces become openings, run ends are welded to their neighbours, and each run gets a confidence.
 * Positions are working-image pixels. A run is { points: [x0, y0, x1, y1], openings }, an opening is measured in
 * pixels along the run from its first point.
 * Confidence rule: a run is trusted when it is long or when an end meets a run that crosses it at a clear angle (a
 * junction), because furniture and texture seldom make long lines or clean T and corner joints.
 */

/** @typedef {{ x0: number, y0: number, x1: number, y1: number }} Segment */
/** @typedef {{ from: number, to: number }} Opening */
/** @typedef {{ points: number[], openings: Opening[] }} Run */
/** @typedef {{ points: number[], openings: Opening[], confidence: 'high' | 'low' }} DetectedRun */
/** @typedef {{ x: number, y: number, ux: number, uy: number }} Line */
/** @typedef {{ line: Line, members: Segment[] }} Group */

/** @type {number} The angle in degrees at or above which two runs count as crossing, not continuing. */
const CROSSING_ANGLE_DEG = 30;

/**
 * Turn simplified polylines into segments, one per edge, and keep those of at least a minimum length.
 * @param {number[][]} polylines - Flat polylines [x0, y0, x1, y1, ...].
 * @param {number} minLength - The shortest segment kept, in pixels.
 * @returns {Segment[]} The segments, in polyline order.
 */
export function polylinesToSegments(polylines, minLength) {
   /** @type {Segment[]} The segments found. */
   const segments = [];
   for (const line of polylines) {
      for (let index = 0; index + 3 < line.length; index += 2) {
         /** @type {Segment} The edge from this vertex to the next. */
         const segment = {
            x0: line[index],
            y0: line[index + 1],
            x1: line[index + 2],
            y1: line[index + 3],
         };
         if (Math.hypot(segment.x1 - segment.x0, segment.y1 - segment.y0) >= minLength) {
            segments.push(segment);
         }
      }
   }
   return segments;
}

/**
 * Drop the segments that lie along an image edge: within 3 degrees of parallel to it and with both ends within
 * `margin` pixels of it. These are the map's own frame.
 * @param {Segment[]} segments - The segments to filter.
 * @param {number} width - The image width in pixels.
 * @param {number} height - The image height in pixels.
 * @param {number} margin - How close to the edge a frame line lies, in pixels.
 * @returns {Segment[]} The segments that are not part of the frame.
 */
export function dropBorderSegments(segments, width, height, margin) {
   /** @type {number} The tangent of 3 degrees: the largest cross-extent per unit of length for a parallel line. */
   const slope = Math.tan((3 * Math.PI) / 180);
   return segments.filter((segment) => {
      /** @type {number} The segment's x extent. */
      const dx = Math.abs(segment.x1 - segment.x0);
      /** @type {number} The segment's y extent. */
      const dy = Math.abs(segment.y1 - segment.y0);
      if (dy <= dx * slope) {
         /** @type {number} The larger y, nearest the bottom edge. */
         const low = Math.max(segment.y0, segment.y1);
         /** @type {number} The smaller y, nearest the top edge. */
         const high = Math.min(segment.y0, segment.y1);
         return !(low <= margin || high >= height - margin);
      }
      if (dx <= dy * slope) {
         /** @type {number} The larger x, nearest the right edge. */
         const right = Math.max(segment.x0, segment.x1);
         /** @type {number} The smaller x, nearest the left edge. */
         const left = Math.min(segment.x0, segment.x1);
         return !(right <= margin || left >= width - margin);
      }
      return true;
   });
}

/**
 * The angle in degrees between two directions of lines, folded to 0..90.
 * @param {number} ax - The first direction's x.
 * @param {number} ay - The first direction's y.
 * @param {number} bx - The second direction's x.
 * @param {number} by - The second direction's y.
 * @returns {number} The angle between the two lines, 0 for parallel and 90 for perpendicular.
 */
function lineAngle(ax, ay, bx, by) {
   /** @type {number} The angle in radians, from the absolute cross and dot products. */
   const angle = Math.atan2(Math.abs(ax * by - ay * bx), Math.abs(ax * bx + ay * by));
   return (angle * 180) / Math.PI;
}

/**
 * The distance from a point to the infinite line through a segment's reference point along a unit direction.
 * @param {number} px - The point's x.
 * @param {number} py - The point's y.
 * @param {Line} line - The reference point and unit direction.
 * @returns {number} The unsigned perpendicular distance.
 */
function lineDistance(px, py, line) {
   return Math.abs((px - line.x) * line.uy - (py - line.y) * line.ux);
}

/**
 * Merge collinear segments into runs. Segments are grouped when they are within `angleTolDeg` of the direction of
 * the group's longest segment and both ends lie within `lineTol` of its line. Inside a group the segments are
 * ordered along the line: a gap below `bridgeGap` is closed, a gap up to `openingGap` closes and is recorded as an
 * opening, a longer gap starts a new run. A run lies on the group's line shifted by the length-weighted mean offset
 * of its segments, and its direction has a non-negative y (a vertical run goes top to bottom, a horizontal one
 * left to right).
 * @param {Segment[]} segments - The segments to merge.
 * @param {{ angleTolDeg: number, lineTol: number, bridgeGap: number, openingGap: number }} options - The angle
 * tolerance in degrees, the line tolerance, the largest gap closed silently and the largest gap recorded as an
 * opening, all in pixels.
 * @returns {Run[]} The runs, straight, with their openings.
 */
export function mergeCollinear(segments, options) {
   /** @type {Segment[]} The segments, longest first; the sort is stable, so equal lengths keep their order. */
   const ordered = segments.slice().sort((a, b) => {
      return Math.hypot(b.x1 - b.x0, b.y1 - b.y0) - Math.hypot(a.x1 - a.x0, a.y1 - a.y0);
   });
   /** @type {Group[]} The groups of collinear segments. */
   const groups = [];
   for (const segment of ordered) {
      /** @type {number} The segment's length. */
      const length = Math.hypot(segment.x1 - segment.x0, segment.y1 - segment.y0);
      if (length === 0) {
         continue;
      }
      /** @type {Group | undefined} The group the segment joins. */
      const group = groups.find((candidate) => {
         return lineAngle(candidate.line.ux, candidate.line.uy, segment.x1 - segment.x0, segment.y1 - segment.y0)
               <= options.angleTolDeg
            && lineDistance(segment.x0, segment.y0, candidate.line) <= options.lineTol
            && lineDistance(segment.x1, segment.y1, candidate.line) <= options.lineTol;
      });
      if (group) {
         group.members.push(segment);
         continue;
      }
      /** @type {number} The unit direction x, flipped so that y is non-negative. */
      let ux = (segment.x1 - segment.x0) / length;
      /** @type {number} The unit direction y, flipped so that it is non-negative. */
      let uy = (segment.y1 - segment.y0) / length;
      if (uy < 0 || (uy === 0 && ux < 0)) {
         ux = -ux;
         uy = -uy;
      }
      groups.push({
         line: {
            x: segment.x0,
            y: segment.y0,
            ux,
            uy,
         },
         members: [segment],
      });
   }
   /** @type {Run[]} The runs built. */
   const runs = [];
   for (const group of groups) {
      runs.push(...groupToRuns(group.line, group.members, options));
   }
   return runs;
}

/**
 * Build the runs of one group of collinear segments.
 * @param {Line} line - The group's reference point and unit direction.
 * @param {Segment[]} members - The group's segments.
 * @param {{ bridgeGap: number, openingGap: number }} options - The gap limits in pixels.
 * @returns {Run[]} The runs the group makes, split where a gap is too wide.
 */
function groupToRuns(line, members, options) {
   /** @type {number} The sum of the perpendicular offsets of the segment ends, weighted by segment length. */
   let offsetSum = 0;
   /** @type {number} The sum of the weights. */
   let weightSum = 0;
   /** @type {number[][]} The extent of each segment along the line as [start, end]. */
   const spans = members.map((segment) => {
      /** @type {number} The segment's length, its weight. */
      const weight = Math.hypot(segment.x1 - segment.x0, segment.y1 - segment.y0);
      for (const [px, py] of [
         [
            segment.x0,
            segment.y0,
         ],
         [
            segment.x1,
            segment.y1,
         ],
      ]) {
         offsetSum += weight * ((px - line.x) * -line.uy + (py - line.y) * line.ux);
         weightSum += weight;
      }
      /** @type {number} The start's position along the line. */
      const a = (segment.x0 - line.x) * line.ux + (segment.y0 - line.y) * line.uy;
      /** @type {number} The end's position along the line. */
      const b = (segment.x1 - line.x) * line.ux + (segment.y1 - line.y) * line.uy;
      return [
         Math.min(a, b),
         Math.max(a, b),
      ];
   });
   spans.sort((a, b) => a[0] - b[0]);
   /** @type {number} The mean offset of the segments from the reference line. */
   const offset = offsetSum / weightSum;
   /** @type {Run[]} The runs found. */
   const runs = [];
   /** @type {number[]} The span of the run being built, [start, end]. */
   let current = spans[0].slice();
   /** @type {number[][]} The openings of the run being built, in positions along the line. */
   let gaps = [];
   /**
    * Close the run being built and add it to the result.
    * @returns {void}
    */
   const finish = () => {
      runs.push({
         points: [
            line.x + line.ux * current[0] - line.uy * offset + 0,
            line.y + line.uy * current[0] + line.ux * offset + 0,
            line.x + line.ux * current[1] - line.uy * offset + 0,
            line.y + line.uy * current[1] + line.ux * offset + 0,
         ],
         openings: gaps.map(([from, to]) => {
            return {
               from: from - current[0],
               to: to - current[0],
            };
         }),
      });
   };
   for (const span of spans.slice(1)) {
      /** @type {number} The gap between the run so far and this span; negative when they overlap. */
      const gap = span[0] - current[1];
      if (gap > options.openingGap) {
         finish();
         current = span.slice();
         gaps = [];
         continue;
      }
      if (gap >= options.bridgeGap) {
         gaps.push([
            current[1],
            span[0],
         ]);
      }
      current[1] = Math.max(current[1], span[1]);
   }
   finish();
   return runs;
}

/**
 * The position of a run's end as a pair.
 * @param {Run} run - The run whose end is read.
 * @param {0 | 1} end - 0 for the first end, 1 for the second.
 * @returns {number[]} The end as [x, y].
 */
function endOf(run, end) {
   return [
      run.points[end * 2],
      run.points[end * 2 + 1],
   ];
}

/**
 * The nearest point of a segment to a point.
 * @param {number[]} point - The point as [x, y].
 * @param {number[]} points - The segment as [x0, y0, x1, y1].
 * @returns {{ x: number, y: number, distance: number }} The nearest point and its distance.
 */
function nearestOnSegment(point, points) {
   /** @type {number} The segment's x extent. */
   const dx = points[2] - points[0];
   /** @type {number} The segment's y extent. */
   const dy = points[3] - points[1];
   /** @type {number} The squared segment length. */
   const lengthSquared = dx * dx + dy * dy;
   /** @type {number} The position of the projection along the segment, clamped to 0..1. */
   const along = lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((point[0] - points[0]) * dx + (point[1] - points[1]) * dy) / lengthSquared));
   /** @type {number} The nearest point's x. */
   const x = points[0] + along * dx;
   /** @type {number} The nearest point's y. */
   const y = points[1] + along * dy;
   return {
      x,
      y,
      distance: Math.hypot(point[0] - x, point[1] - y),
   };
}

/**
 * Weld run ends. Ends of different runs within `radius` of each other (grouped transitively) move to the mean of
 * the group; an end not welded that lies within `radius` of another run's body moves onto the nearest point of that
 * run. A run's own two ends never weld to each other. Openings keep their position in the plane: their offsets are
 * measured again from the moved first point.
 * @param {Run[]} runs - The runs to weld.
 * @param {number} radius - The welding radius in pixels.
 * @returns {Run[]} New runs with the moved ends.
 */
export function weldEnds(runs, radius) {
   /** @type {number[][]} The ends of all runs, two per run, as [x, y]. */
   const ends = runs.flatMap((run) => [
      endOf(run, 0),
      endOf(run, 1),
   ]);
   /** @type {number[]} The union-find parent of each end. */
   const parent = ends.map((_, index) => index);
   /**
    * Find the root of an end's group, shortening the path on the way.
    * @param {number} index - The end index.
    * @returns {number} The root index.
    */
   const find = (index) => {
      while (parent[index] !== index) {
         parent[index] = parent[parent[index]];
         index = parent[index];
      }
      return index;
   };
   for (let i = 0; i < ends.length; i++) {
      for (let j = i + 1; j < ends.length; j++) {
         if ((i >> 1) !== (j >> 1) && Math.hypot(ends[i][0] - ends[j][0], ends[i][1] - ends[j][1]) <= radius) {
            parent[find(i)] = find(j);
         }
      }
   }
   /** @type {Map<number, number[]>} The sum of x, the sum of y and the count of each group. */
   const sums = new Map();
   for (let i = 0; i < ends.length; i++) {
      /** @type {number[]} The group's running sums. */
      const sum = sums.get(find(i)) ?? [
         0,
         0,
         0,
      ];
      sum[0] += ends[i][0];
      sum[1] += ends[i][1];
      sum[2] += 1;
      sums.set(find(i), sum);
   }
   /** @type {number[][]} The new position of each end. */
   const moved = ends.map((end, index) => {
      /** @type {number[]} The group's running sums. */
      const sum = sums.get(find(index));
      if (sum[2] > 1) {
         return [
            sum[0] / sum[2],
            sum[1] / sum[2],
         ];
      }
      /** @type {{ x: number, y: number, distance: number } | null} The nearest body point of another run. */
      let best = null;
      runs.forEach((other, otherIndex) => {
         if (otherIndex === index >> 1) {
            return;
         }
         /** @type {{ x: number, y: number, distance: number }} The nearest point of this run. */
         const hit = nearestOnSegment(end, other.points);
         if (hit.distance <= radius && (best === null || hit.distance < best.distance)) {
            best = hit;
         }
      });
      return best === null ? end : [
         best.x,
         best.y,
      ];
   });
   return runs.map((run, index) => {
      /** @type {number[]} The new points of the run. */
      const points = [
         ...moved[index * 2],
         ...moved[index * 2 + 1],
      ];
      /** @type {number} The old run length. */
      const oldLength = Math.hypot(run.points[2] - run.points[0], run.points[3] - run.points[1]);
      /** @type {number} The new run length. */
      const newLength = Math.hypot(points[2] - points[0], points[3] - points[1]);
      return {
         points,
         openings: run.openings.map((opening) => {
            return {
               from: reproject(run.points, points, opening.from, oldLength, newLength),
               to: reproject(run.points, points, opening.to, oldLength, newLength),
            };
         }),
      };
   });
}

/**
 * Re-measure an offset along a run after its ends moved: the point at the offset keeps its place in the plane and
 * is measured along the new direction from the new first point, clamped to the new run.
 * @param {number[]} oldPoints - The run's old points.
 * @param {number[]} newPoints - The run's new points.
 * @param {number} offset - The old offset from the old first point.
 * @param {number} oldLength - The old run length.
 * @param {number} newLength - The new run length.
 * @returns {number} The new offset.
 */
function reproject(oldPoints, newPoints, offset, oldLength, newLength) {
   if (oldLength === 0 || newLength === 0) {
      return offset;
   }
   /** @type {number} The point's x in the plane. */
   const x = oldPoints[0] + ((oldPoints[2] - oldPoints[0]) / oldLength) * offset;
   /** @type {number} The point's y in the plane. */
   const y = oldPoints[1] + ((oldPoints[3] - oldPoints[1]) / oldLength) * offset;
   /** @type {number} The projection of the point on the new run's direction. */
   const along = ((x - newPoints[0]) * (newPoints[2] - newPoints[0])
      + (y - newPoints[1]) * (newPoints[3] - newPoints[1])) / newLength;
   return Math.max(0, Math.min(newLength, along));
}

/**
 * Rate each run. A run is high confidence when it is at least `longLength` long, or when one of its ends lies within
 * `touchRadius` of another run that crosses it at 30 degrees or more; otherwise it is low.
 * @param {Run[]} runs - The runs to rate.
 * @param {{ longLength: number, touchRadius: number }} options - The length for a long run and the reach of an end
 * to a crossing run, in pixels.
 * @returns {DetectedRun[]} The runs with their confidence.
 */
export function rateRuns(runs, options) {
   return runs.map((run, index) => {
      /** @type {number} The run's length. */
      const length = Math.hypot(run.points[2] - run.points[0], run.points[3] - run.points[1]);
      /** @type {boolean} Whether an end touches a crossing run. */
      const touching = [
         0,
         1,
      ].some((end) => {
         return runs.some((other, otherIndex) => {
            return otherIndex !== index
               && nearestOnSegment(endOf(run, end), other.points).distance <= options.touchRadius
               && lineAngle(
                  run.points[2] - run.points[0],
                  run.points[3] - run.points[1],
                  other.points[2] - other.points[0],
                  other.points[3] - other.points[1],
               ) >= CROSSING_ANGLE_DEG;
         });
      });
      return {
         points: run.points,
         openings: run.openings,
         confidence: length >= options.longLength || touching ? 'high' : 'low',
      };
   });
}
