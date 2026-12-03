/**
 * Tracing of one-pixel skeletons (from `thin`) into polylines, and polyline simplification.
 * Nodes are the free ends (one set neighbour) and the junction blobs (8-connected groups of pixels with three or more
 * set neighbours; thinning leaves such a blob, not one pixel, at a junction). A blob is one node at its centroid, so a
 * T junction yields three lines. Collapsing a junction blob to its centroid adapts the tracer of scripts/detect-core.js
 * of the FAW project (MIT); the notice is in NOTICE.md.
 * Algorithm for simplification: Douglas and Peucker 1973, "Algorithms for the reduction of the number of points
 * required to represent a digitized line or its caricature", Cartographica 10(2); Ramer 1972, "An iterative procedure
 * for the polygonal approximation of plane curves", Computer Graphics and Image Processing 1(3).
 */

import { dropSimplePixels } from './thin.js';

/** @type {number[][]} The eight neighbour offsets as [dx, dy]: orthogonal first, then diagonal. */
const OFFSETS = [
   [
      0,
      -1,
   ],
   [
      1,
      0,
   ],
   [
      0,
      1,
   ],
   [
      -1,
      0,
   ],
   [
      1,
      -1,
   ],
   [
      1,
      1,
   ],
   [
      -1,
      1,
   ],
   [
      -1,
      -1,
   ],
];

/**
 * List the set 8-neighbours of a pixel.
 * @param {Uint8Array} skeleton - The skeleton mask.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} index - The pixel index.
 * @returns {number[]} The indices of the set neighbours, orthogonal ones first.
 */
function setNeighbours(skeleton, width, height, index) {
   /** @type {number} The pixel column. */
   const x = index % width;
   /** @type {number} The pixel row. */
   const y = (index - x) / width;
   /** @type {number[]} The set neighbours found. */
   const found = [];
   for (const [dx, dy] of OFFSETS) {
      /** @type {number} The neighbour column. */
      const nx = x + dx;
      /** @type {number} The neighbour row. */
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && skeleton[ny * width + nx]) {
         found.push(ny * width + nx);
      }
   }
   return found;
}

/**
 * Trace a skeleton into polylines. The skeleton first loses its simple points (see `dropSimplePixels`), so a corner or
 * a stair step cannot read as a junction. Each skeleton pixel between nodes is visited once. A line runs from a node to
 * the next node; a closed loop with no node is traced from its first pixel in scan order and ends on that pixel's
 * point.
 * @param {Uint8Array} rawSkeleton - The skeleton mask from `thin`.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @returns {number[][]} Flat polylines [x0, y0, x1, y1, ...] in pixel-centre coordinates (pixel (x, y) is at
 * (x + 0.5, y + 0.5)).
 */
export function traceSkeleton(rawSkeleton, width, height) {
   /** @type {Uint8Array} The minimal 8-connected skeleton. */
   const skeleton = dropSimplePixels(rawSkeleton, width, height);
   /** @type {number} The pixel count. */
   const size = width * height;
   /** @type {Uint8Array} The set-neighbour count of each skeleton pixel. */
   const degrees = new Uint8Array(size);
   /** @type {number[][]} The set neighbours of each skeleton pixel. */
   const around = new Array(size);
   for (let i = 0; i < size; i++) {
      if (skeleton[i]) {
         around[i] = setNeighbours(skeleton, width, height, i);
         degrees[i] = around[i].length;
      }
   }

   // Junction blobs: 8-connected pixels with three or more neighbours, each one node at its centroid.
   /** @type {Int32Array} The blob id of each pixel, -1 for none. */
   const blob = new Int32Array(size).fill(-1);
   /** @type {number[][]} The centroid [x, y] of each blob, in pixel-centre coordinates. */
   const centres = [];
   for (let i = 0; i < size; i++) {
      if (!skeleton[i] || degrees[i] < 3 || blob[i] >= 0) {
         continue;
      }
      /** @type {number} The new blob id. */
      const id = centres.length;
      /** @type {number[]} The pixels still to expand. */
      const stack = [i];
      blob[i] = id;
      /** @type {number} The sum of member columns. */
      let sumX = 0;
      /** @type {number} The sum of member rows. */
      let sumY = 0;
      /** @type {number} The member count. */
      let members = 0;
      while (stack.length > 0) {
         /** @type {number} The pixel being expanded. */
         const pixel = stack.pop();
         sumX += pixel % width;
         sumY += Math.floor(pixel / width);
         members++;
         for (const n of around[pixel]) {
            if (degrees[n] >= 3 && blob[n] < 0) {
               blob[n] = id;
               stack.push(n);
            }
         }
      }
      centres.push([
         sumX / members + 0.5,
         sumY / members + 0.5,
      ]);
   }

   /**
    * Whether a pixel is a node: a free end or a junction blob member.
    * @param {number} i - The pixel index.
    * @returns {boolean} True for a node pixel.
    */
   const isNode = (i) => degrees[i] === 1 || blob[i] >= 0;
   /**
    * The node identity of a node pixel: its blob, or the pixel itself for a free end.
    * @param {number} i - The node pixel index.
    * @returns {string} A key naming the node.
    */
   const nodeKey = (i) => (blob[i] >= 0 ? `b${blob[i]}` : `e${i}`);
   /**
    * The point of a pixel: the blob centroid for a junction pixel, else the pixel centre.
    * @param {number} i - The pixel index.
    * @returns {number[]} The point [x, y].
    */
   const pointOf = (i) => {
      if (blob[i] >= 0) {
         return centres[blob[i]];
      }
      return [
         (i % width) + 0.5,
         Math.floor(i / width) + 0.5,
      ];
   };

   /** @type {Uint8Array} Whether a non-node pixel was already part of a line. */
   const visited = new Uint8Array(size);
   /** @type {Set<string>} The node pairs joined by a line with no pixel between them. */
   const direct = new Set();
   /** @type {number[][]} The polylines found. */
   const lines = [];

   // Lines between nodes.
   for (let start = 0; start < size; start++) {
      if (!skeleton[start] || !isNode(start)) {
         continue;
      }
      for (const first of around[start]) {
         if (blob[start] >= 0 && blob[first] === blob[start]) {
            continue;
         }
         if (isNode(first)) {
            /** @type {string} The key of the two nodes, smaller first. */
            const a = nodeKey(start);
            /** @type {string} The other node's key. */
            const b = nodeKey(first);
            if (a === b) {
               continue;
            }
            /** @type {string} The pair key. */
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (direct.has(key)) {
               continue;
            }
            direct.add(key);
            lines.push([
               ...pointOf(start),
               ...pointOf(first),
            ]);
            continue;
         }
         if (visited[first]) {
            continue;
         }
         /** @type {number[]} The points of the line being walked. */
         const line = [...pointOf(start)];
         /** @type {number} The pixel walked from. */
         let previous = start;
         /** @type {number} The pixel being stepped on. */
         let current = first;
         /** @type {number} The count of non-node pixels walked. */
         let interior = 0;
         /** @type {number} The node pixel the line ends on, -1 for a dead end. */
         let end = -1;
         while (true) {
            if (isNode(current)) {
               line.push(...pointOf(current));
               end = current;
               break;
            }
            visited[current] = 1;
            interior++;
            line.push(...pointOf(current));
            /** @type {number[]} The pixels the line can continue to. */
            const onward = around[current].filter((n) => n !== previous && (isNode(n) || !visited[n]));
            if (onward.length === 0) {
               break;
            }
            previous = current;
            current = onward.find((n) => isNode(n)) ?? onward[0];
         }
         // A walk that leaves a junction blob and returns to it within two pixels is a blob artefact, not a wall.
         if (end >= 0 && blob[end] >= 0 && blob[end] === blob[start] && interior < 3) {
            continue;
         }
         lines.push(line);
      }
   }

   // Closed loops: unvisited pixels with two neighbours and no node on them.
   for (let start = 0; start < size; start++) {
      if (!skeleton[start] || isNode(start) || visited[start]) {
         continue;
      }
      /** @type {number[]} The pixels of the loop. */
      const loop = [start];
      visited[start] = 1;
      /** @type {number} The pixel being stepped on. */
      let current = start;
      while (true) {
         /** @type {number|undefined} The next unvisited neighbour. */
         const next = around[current].find((n) => !visited[n] && !isNode(n));
         if (next === undefined) {
            break;
         }
         visited[next] = 1;
         loop.push(next);
         current = next;
      }
      if (loop.length >= 4 && around[current].includes(start)) {
         /** @type {number[]} The closed loop's points. */
         const line = [];
         for (const pixel of [
            ...loop,
            start,
         ]) {
            line.push(...pointOf(pixel));
         }
         lines.push(line);
      }
   }
   return lines;
}

/**
 * The distance from a point to a segment.
 * @param {number} px - The point's x.
 * @param {number} py - The point's y.
 * @param {number} ax - The segment start x.
 * @param {number} ay - The segment start y.
 * @param {number} bx - The segment end x.
 * @param {number} by - The segment end y.
 * @returns {number} The distance to the nearest point of the segment.
 */
function segmentDistance(px, py, ax, ay, bx, by) {
   /** @type {number} The segment's x extent. */
   const dx = bx - ax;
   /** @type {number} The segment's y extent. */
   const dy = by - ay;
   /** @type {number} The squared segment length. */
   const lengthSquared = dx * dx + dy * dy;
   if (lengthSquared === 0) {
      return Math.hypot(px - ax, py - ay);
   }
   /** @type {number} The projection of the point on the segment, clamped to 0..1. */
   const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
   return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Simplify a polyline with the Douglas-Peucker algorithm, measuring the distance to the segment. The ends are kept.
 * @param {number[]} points - The flat polyline [x0, y0, x1, y1, ...].
 * @param {number} epsilon - The largest distance a dropped point may lie from the simplified line.
 * @returns {number[]} The flat simplified polyline.
 */
export function simplifyPolyline(points, epsilon) {
   /** @type {number} The point count. */
   const count = points.length / 2;
   if (count < 3) {
      return [...points];
   }
   /** @type {Uint8Array} Whether each point is kept. */
   const keep = new Uint8Array(count);
   keep[0] = 1;
   keep[count - 1] = 1;
   /** @type {number[][]} The index ranges still to examine. */
   const stack = [[
      0,
      count - 1,
   ]];
   while (stack.length > 0) {
      const [first, last] = stack.pop();
      /** @type {number} The largest distance in the range. */
      let farthest = 0;
      /** @type {number} The index of the farthest point. */
      let at = -1;
      for (let i = first + 1; i < last; i++) {
         /** @type {number} The point's distance to the range's segment. */
         const distance = segmentDistance(
            points[2 * i],
            points[2 * i + 1],
            points[2 * first],
            points[2 * first + 1],
            points[2 * last],
            points[2 * last + 1],
         );
         if (distance > farthest) {
            farthest = distance;
            at = i;
         }
      }
      if (at >= 0 && farthest > epsilon) {
         keep[at] = 1;
         stack.push([
            first,
            at,
         ], [
            at,
            last,
         ]);
      }
   }
   /** @type {number[]} The kept points. */
   const out = [];
   for (let i = 0; i < count; i++) {
      if (keep[i]) {
         out.push(points[2 * i], points[2 * i + 1]);
      }
   }
   return out;
}
