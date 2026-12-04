/**
 * The wall detector pipeline: map image pixels in, straight wall runs with openings and a confidence out.
 * Every size is a function of `spacePx`, one grid space in working-image pixels, so the same table serves any map
 * scale.
 */
import { inkMask, luminance } from './ink.js';
import { clearBorder, closeMask, openMask, removeSmallComponents } from './morphology.js';
import { pruneSpurs, thin } from './thin.js';
import { simplifyPolyline, traceSkeleton } from './trace.js';
import { dropBorderSegments, mergeCollinear, polylinesToSegments, rateRuns, weldEnds } from './runs.js';

/**
 * The pipeline's parameters as functions of the space size in working pixels.
 * @type {Record<string, (spacePx: number) => number>}
 */
export const DETECT_PARAMS = {
   inkWindow: (s) => Math.max(15, Math.round(s)),
   borderMargin: (s) => Math.max(2, Math.round(0.1 * s)),
   minArea: (s) => Math.max(16, Math.round(0.1 * s * s)),
   spurLength: (s) => Math.max(4, Math.round(0.25 * s)),
   minSegment: (s) => 1.5 * s,
   frameMargin: (s) => 0.5 * s,
   lineTol: (s) => Math.max(2, 0.1 * s),
   bridgeGap: (s) => 0.45 * s,
   openingGap: (s) => 1.6 * s,
   weldRadius: (s) => 0.25 * s,
   longLength: (s) => 6 * s,
   touchRadius: (s) => 0.5 * s,
};

/** @type {number} The ink ratio to the local mean. */
const INK_RATIO = 0.72;

/** @type {number} The luminance at or above which a pixel is never ink. */
const INK_MAX_LUMA = 200;

/** @type {number} The Douglas-Peucker tolerance in pixels. */
const SIMPLIFY_EPSILON = 1.5;

/** @type {number} The angle tolerance in degrees for merging collinear segments and finding frame lines. */
const ANGLE_TOL_DEG = 3;

/**
 * Detect wall runs in a map image.
 * @param {{ data: Uint8ClampedArray, width: number, height: number }} image - The RGBA pixels.
 * @param {number} spacePx - One grid space in image pixels.
 * @param {AbortSignal} [signal] - Aborts the detection between stages.
 * @returns {{ runs: import('./runs.js').DetectedRun[], stats: { inkShare: number, segments: number } }} The runs
 * and the ink share after cleaning (two decimals) and the segment count after dropping the frame.
 */
export function detectRuns(image, spacePx, signal) {
   /** @type {number} The image width in pixels. */
   const width = image.width;
   /** @type {number} The image height in pixels. */
   const height = image.height;
   /** @type {Record<string, (spacePx: number) => number>} The parameter table. */
   const p = DETECT_PARAMS;
   signal?.throwIfAborted();
   /** @type {Uint8Array} The ink mask. */
   let mask = inkMask(luminance(image.data, width, height), width, height, {
      window: p.inkWindow(spacePx),
      ratio: INK_RATIO,
      maxLuma: INK_MAX_LUMA,
   });
   signal?.throwIfAborted();
   mask = clearBorder(mask, width, height, p.borderMargin(spacePx));
   signal?.throwIfAborted();
   mask = openMask(closeMask(mask, width, height, 2), width, height, 1);
   signal?.throwIfAborted();
   mask = removeSmallComponents(mask, width, height, p.minArea(spacePx));
   signal?.throwIfAborted();
   /** @type {number} The number of ink pixels left. */
   let ink = 0;
   for (const value of mask) {
      ink += value ? 1 : 0;
   }
   /** @type {Uint8Array} The pruned skeleton. */
   const skeleton = pruneSpurs(thin(mask, width, height), width, height, p.spurLength(spacePx));
   signal?.throwIfAborted();
   /** @type {number[][]} The simplified polylines. */
   const polylines = traceSkeleton(skeleton, width, height).map((line) => simplifyPolyline(line, SIMPLIFY_EPSILON));
   signal?.throwIfAborted();
   /** @type {import('./runs.js').Segment[]} The segments inside the map frame. */
   const segments = dropBorderSegments(
      polylinesToSegments(polylines, p.minSegment(spacePx)),
      width,
      height,
      p.frameMargin(spacePx),
   );
   signal?.throwIfAborted();
   /** @type {import('./runs.js').Run[]} The welded runs. */
   const welded = weldEnds(
      mergeCollinear(segments, {
         angleTolDeg: ANGLE_TOL_DEG,
         lineTol: p.lineTol(spacePx),
         bridgeGap: p.bridgeGap(spacePx),
         openingGap: p.openingGap(spacePx),
      }),
      p.weldRadius(spacePx),
   );
   signal?.throwIfAborted();
   return {
      runs: rateRuns(welded, {
         longLength: p.longLength(spacePx),
         touchRadius: p.touchRadius(spacePx),
      }),
      stats: {
         inkShare: Math.round((ink / (width * height)) * 100) / 100,
         segments: segments.length,
      },
   };
}
