/**
 * Thinning of binary masks (Uint8Array of width * height entries, 1 = set) to one-pixel centre lines. Pixels outside
 * the image count as unset.
 * Algorithm: parallel thinning. Source: Zhang and Suen 1984, "A fast parallel algorithm for thinning digital
 * patterns", Communications of the ACM 27(3). A final pass deletes the simple points the algorithm leaves behind
 * (Rosenfeld 1970, "Connectivity in digital pictures", JACM 17(1): a point whose removal changes neither the
 * 8-connected foreground nor the 4-connected background), so staircase corners and junction blobs reduce to a minimal
 * 8-connected skeleton.
 */

/**
 * Whether the ring position pair of a pixel's eight neighbours is 8-adjacent. The ring runs N, NE, E, SE, S, SW, W, NW
 * (indices 0 to 7): consecutive entries touch, and so do two orthogonal entries two steps apart (N and E).
 * @param {number} a - The first ring index.
 * @param {number} b - The second ring index.
 * @returns {boolean} True when the two neighbours are 8-adjacent to each other.
 */
function ringAdjacent(a, b) {
   /** @type {number} The cyclic distance between the two ring indices. */
   const gap = Math.min((a - b + 8) % 8, (b - a + 8) % 8);
   return gap === 1 || (gap === 2 && a % 2 === 0);
}

/**
 * Whether a set pixel can be deleted without changing the connectivity of the foreground (8-connected) or of the
 * background (4-connected), and is not a line end.
 * @param {Uint8Array} padded - The padded mask.
 * @param {number} index - The pixel's index in the padded mask.
 * @param {number} stride - The padded row length.
 * @returns {boolean} True when the pixel is a simple point with at least two set neighbours.
 */
function isRemovable(padded, index, stride) {
   /** @type {number[]} The neighbours in ring order N, NE, E, SE, S, SW, W, NW. */
   const ring = [
      padded[index - stride],
      padded[index - stride + 1],
      padded[index + 1],
      padded[index + stride + 1],
      padded[index + stride],
      padded[index + stride - 1],
      padded[index - 1],
      padded[index - stride - 1],
   ];
   /** @type {number} The number of set neighbours. */
   let set = 0;
   for (const value of ring) {
      set += value;
   }
   if (set < 2) {
      return false;
   }

   // Foreground components among the set neighbours, by union-find over the ring.
   /** @type {number[]} The union-find parent of each ring index. */
   const parent = [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
   ];
   /**
    * Find a ring index's component root.
    * @param {number} node - The ring index.
    * @returns {number} The root index.
    */
   const find = (node) => {
      /** @type {number} The walking index. */
      let current = node;
      while (parent[current] !== current) {
         current = parent[current];
      }
      return current;
   };
   /** @type {number} The number of foreground components found. */
   let components = 0;
   for (let a = 0; a < 8; a++) {
      if (ring[a]) {
         components++;
         for (let b = 0; b < a; b++) {
            if (ring[b] && ringAdjacent(a, b) && find(a) !== find(b)) {
               parent[find(a)] = find(b);
               components--;
            }
         }
      }
   }
   if (components !== 1) {
      return false;
   }

   // Background components 4-adjacent to the pixel: unset orthogonal neighbours, joined across an unset corner.
   /** @type {number} The number of unset orthogonal neighbours. */
   let background = 0;
   /** @type {number} The number of unset corners joining two unset orthogonal neighbours. */
   let links = 0;
   for (let k = 0; k < 8; k += 2) {
      if (!ring[k]) {
         background++;
         if (!ring[(k + 1) % 8] && !ring[(k + 2) % 8]) {
            links++;
         }
      }
   }
   /** @type {number} The number of background components. */
   const backgroundComponents = background === 4 && links === 4 ? 1 : background - links;
   return backgroundComponents === 1;
}

/**
 * Delete every simple point that is not a line end, repeating until none is left, in a padded mask.
 * @param {Uint8Array} padded - The padded mask, changed in place.
 * @param {number} stride - The padded row length.
 * @param {number} rows - The padded row count.
 * @returns {boolean} True when at least one pixel was deleted.
 */
function dropSimplePoints(padded, stride, rows) {
   /** @type {boolean} Whether any pixel was deleted. */
   let any = false;
   /** @type {boolean} Whether the current pass deleted a pixel. */
   let changed = true;
   while (changed) {
      changed = false;
      for (let y = 1; y < rows - 1; y++) {
         for (let x = 1; x < stride - 1; x++) {
            /** @type {number} The pixel's padded index. */
            const index = y * stride + x;
            if (padded[index] && isRemovable(padded, index, stride)) {
               padded[index] = 0;
               changed = true;
               any = true;
            }
         }
      }
   }
   return any;
}

/**
 * Delete the simple points of a skeleton, leaving a minimal 8-connected skeleton.
 * @param {Uint8Array} skeleton - The skeleton mask.
 * @param {number} width - The number of pixel columns.
 * @param {number} height - The number of pixel rows.
 * @returns {Uint8Array} A new mask without the simple points.
 */
export function dropSimplePixels(skeleton, width, height) {
   /** @type {number} The padded row length. */
   const stride = width + 2;
   /** @type {Uint8Array} The mask with a one-pixel unset border. */
   const padded = new Uint8Array(stride * (height + 2));
   for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
         padded[(y + 1) * stride + x + 1] = skeleton[y * width + x] ? 1 : 0;
      }
   }
   dropSimplePoints(padded, stride, height + 2);
   /** @type {Uint8Array} The unpadded result. */
   const out = new Uint8Array(width * height);
   for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
         out[y * width + x] = padded[(y + 1) * stride + x + 1];
      }
   }
   return out;
}

/**
 * Thin a mask to a one-pixel skeleton.
 * @param {Uint8Array} mask - The input mask; any non-zero entry is set.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @returns {Uint8Array} A new mask holding the skeleton.
 */
export function thin(mask, width, height) {
   /** @type {number} The padded row length. */
   const stride = width + 2;
   /** @type {number} The padded row count. */
   const rows = height + 2;
   /** @type {Uint8Array} The mask with a one-pixel unset border. */
   const padded = new Uint8Array(stride * rows);
   for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
         padded[(y + 1) * stride + x + 1] = mask[y * width + x] ? 1 : 0;
      }
   }
   /** @type {number[]} The pixels the current sub-iteration deletes. */
   const removals = [];
   /** @type {boolean} Whether the last full iteration deleted a pixel. */
   let changed = true;
   while (changed) {
      changed = false;
      for (let step = 0; step < 2; step++) {
         removals.length = 0;
         for (let y = 1; y < rows - 1; y++) {
            for (let x = 1; x < stride - 1; x++) {
               /** @type {number} The pixel's padded index. */
               const i = y * stride + x;
               if (!padded[i]) {
                  continue;
               }
               // Neighbours P2 to P9 of the paper: N, NE, E, SE, S, SW, W, NW.
               /** @type {number[]} The eight neighbours in paper order. */
               const p = [
                  padded[i - stride],
                  padded[i - stride + 1],
                  padded[i + 1],
                  padded[i + stride + 1],
                  padded[i + stride],
                  padded[i + stride - 1],
                  padded[i - 1],
                  padded[i - stride - 1],
               ];
               /** @type {number} The number of set neighbours. */
               const neighbours = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + p[7];
               if (neighbours < 2 || neighbours > 6) {
                  continue;
               }
               /** @type {number} The number of unset-to-set transitions around the ring. */
               let transitions = 0;
               for (let k = 0; k < 8; k++) {
                  if (p[k] === 0 && p[(k + 1) % 8] === 1) {
                     transitions++;
                  }
               }
               if (transitions !== 1) {
                  continue;
               }
               // p[0] = P2 (N), p[2] = P4 (E), p[4] = P6 (S), p[6] = P8 (W).
               if (step === 0) {
                  if ((p[0] && p[2] && p[4]) || (p[2] && p[4] && p[6])) {
                     continue;
                  }
               } else if ((p[0] && p[2] && p[6]) || (p[0] && p[4] && p[6])) {
                  continue;
               }
               removals.push(i);
            }
         }
         if (removals.length > 0) {
            changed = true;
            for (const i of removals) {
               padded[i] = 0;
            }
         }
      }
   }
   dropSimplePoints(padded, stride, rows);
   /** @type {Uint8Array} The unpadded skeleton. */
   const out = new Uint8Array(width * height);
   for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
         out[y * width + x] = padded[(y + 1) * stride + x + 1];
      }
   }
   return out;
}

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
 * Remove the short branches that end in a free end and join another line, repeating until none is left. A branch is
 * the run of pixels from a free end (one set neighbour) up to, not including, the first pixel with three or more set
 * neighbours (its junction). A line between two free ends is never a branch. Each pass measures every branch on the
 * mask as the pass started, so the result does not depend on scan order. A junction keeps its two longest arms,
 * long arms counting as the longest: when it has fewer than two long arms, the longest short branches stay, and
 * branches of equal length at the cut all stay. Simple points left at the cut are deleted afterwards.
 * @param {Uint8Array} skeleton - The skeleton mask from `thin`.
 * @param {number} width - The width in pixels.
 * @param {number} height - The height in pixels.
 * @param {number} maxLength - The longest branch to remove, in pixels.
 * @returns {Uint8Array} A new mask without the short branches.
 */
export function pruneSpurs(skeleton, width, height, maxLength) {
   /** @type {Uint8Array} The working copy. */
   const out = Uint8Array.from(skeleton);
   /** @type {boolean} Whether any pass removed a branch. */
   let removedAny = false;
   /** @type {boolean} Whether the current pass removed a branch. */
   let removed = true;
   while (removed) {
      removed = false;
      /** @type {Map<number, { arms: number, branches: number[][] }>} The short branches of this pass by junction. */
      const byJunction = new Map();
      for (let start = 0; start < out.length; start++) {
         if (!out[start] || setNeighbours(out, width, height, start).length !== 1) {
            continue;
         }
         /** @type {number[]} The branch pixels, free end first. */
         const branch = [];
         /** @type {number} The pixel walked from. */
         let previous = -1;
         /** @type {number} The pixel being examined. */
         let current = start;
         /** @type {boolean} Whether the walk reached a junction pixel. */
         let junction = false;
         /** @type {number} The set neighbours of the junction pixel. */
         let arms = 0;
         while (branch.length <= maxLength) {
            /** @type {number[]} The set neighbours of the current pixel. */
            const around = setNeighbours(out, width, height, current);
            if (current !== start && around.length >= 3) {
               junction = true;
               arms = around.length;
               break;
            }
            branch.push(current);
            /** @type {number[]} The neighbours other than the pixel just left. */
            const onward = around.filter((n) => n !== previous);
            if (onward.length !== 1) {
               break;
            }
            previous = current;
            current = onward[0];
         }
         if (junction && branch.length <= maxLength) {
            if (!byJunction.has(current)) {
               byJunction.set(current, {
                  arms,
                  branches: [],
               });
            }
            byJunction.get(current).branches.push(branch);
         }
      }
      for (const { arms, branches } of byJunction.values()) {
         /** @type {number} How many short branches the junction keeps so that two arms remain. */
         const keep = 2 - (arms - branches.length);
         /** @type {number[]} The branch lengths, longest first. */
         const lengths = branches.map((branch) => branch.length).sort((a, b) => b - a);
         /** @type {number} Branches shorter than this are removed. */
         const cutoff = keep > 0 ? lengths[keep - 1] : Infinity;
         for (const branch of branches) {
            if (branch.length < cutoff) {
               for (const pixel of branch) {
                  out[pixel] = 0;
               }
               removed = true;
               removedAny = true;
            }
         }
      }
   }
   return removedAny ? dropSimplePixels(out, width, height) : out;
}
