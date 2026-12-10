import { createDraft } from '~/draft/model.js';
import { detectRuns } from '~/detect/detect.js';
import { MarkupError } from '~/errors.js';
import { loadImage, rethrowUnreadable } from '~/scene/background.js';
import { requireBackground } from '~/scene/target.js';

/**
 * @typedef {object} DetectDeps
 * @property {typeof loadImage} loadImage - Loads the background image.
 * @property {typeof detectRuns} detectRuns - Detects the runs in the working pixels.
 */

/** @type {number} The longest side of the detector's working image in pixels. */
export const DETECT_WORK_MAX_SIDE = 2048;

/** @type {number} The decimal factor that rounds an offset to 0.1 px. */
const OFFSET_PRECISION = 10;

/**
 * Size the detector's working image: the longest side is at most `DETECT_WORK_MAX_SIDE`, the aspect is kept and the
 * image is never enlarged.
 * @param {number} naturalWidth - The image width in pixels.
 * @param {number} naturalHeight - The image height in pixels.
 * @returns {{ width: number, height: number }} The working size in whole pixels.
 */
export function workSize(naturalWidth, naturalHeight) {
   /** @type {number} The factor that brings the longest side to the cap; 1 when it already fits. */
   const factor = Math.min(1, DETECT_WORK_MAX_SIDE / Math.max(naturalWidth, naturalHeight));
   return {
      width: Math.round(naturalWidth * factor),
      height: Math.round(naturalHeight * factor),
   };
}

/**
 * Convert an arc-length offset along a run from working pixels to scene pixels. Each segment scales by its own
 * length ratio, so the result is right when the working image and the scene rectangle differ in aspect.
 * @param {number[]} workPoints - The run's flat points in working pixels.
 * @param {number[]} scenePoints - The same points in scene pixels.
 * @param {number} offset - The offset along the working-pixel polyline.
 * @returns {number} The offset along the scene-pixel polyline; the run's length when the offset passes its end.
 */
function toSceneOffset(workPoints, scenePoints, offset) {
   /** @type {number} The working-pixel offset still to walk. */
   let remaining = offset;
   /** @type {number} The scene-pixel length walked so far. */
   let walked = 0;
   for (let i = 2; i < workPoints.length; i += 2) {
      /** @type {number} The segment length in working pixels. */
      const work = Math.hypot(workPoints[i] - workPoints[i - 2], workPoints[i + 1] - workPoints[i - 1]);
      /** @type {number} The segment length in scene pixels. */
      const scene = Math.hypot(scenePoints[i] - scenePoints[i - 2], scenePoints[i + 1] - scenePoints[i - 1]);
      if (remaining <= work) {
         return walked + (work > 0 ? (remaining / work) * scene : 0);
      }
      remaining -= work;
      walked += scene;
   }
   return walked;
}

/**
 * Map detected runs from working-image pixels onto a scene rectangle (padding offset included).
 * @param {import('~/detect/runs.js').DetectedRun[]} runs - The detector's runs in working pixels.
 * @param {{ rect: import('~/scene/target.js').Region, workWidth: number, workHeight: number }} frame - The scene
 * rectangle the working image covers and the working image size.
 * @returns {import('~/draft/model.js').Draft} A draft with run ids counting from r1 and opening ids from o1;
 * openings have the kind `unknown` and points are integers.
 */
export function toSceneRuns(runs, frame) {
   /** @type {number} Scene px per working px along x. */
   const scaleX = frame.rect.width / frame.workWidth;
   /** @type {number} Scene px per working px along y. */
   const scaleY = frame.rect.height / frame.workHeight;
   /** @type {import('~/draft/model.js').Draft} The draft being built. */
   const draft = createDraft();
   for (const run of runs) {
      /** @type {number[]} The run points in scene px. */
      const points = [];
      for (let i = 0; i < run.points.length; i += 2) {
         points.push(
            Math.round(frame.rect.x + run.points[i] * scaleX),
            Math.round(frame.rect.y + run.points[i + 1] * scaleY),
         );
      }
      /** @type {import('~/draft/model.js').Opening[]} The run's openings in scene px. */
      const openings = run.openings.map((opening) => {
         /** @type {string} The new opening id. */
         const id = `o${draft.nextOpening}`;
         draft.nextOpening += 1;
         return {
            id,
            from: Math.round(toSceneOffset(run.points, points, opening.from) * OFFSET_PRECISION) / OFFSET_PRECISION,
            to: Math.round(toSceneOffset(run.points, points, opening.to) * OFFSET_PRECISION) / OFFSET_PRECISION,
            kind: 'unknown',
         };
      });
      draft.runs.push({
         id: `r${draft.nextRun}`,
         kind: 'wall',
         points,
         openings,
      });
      draft.nextRun += 1;
   }
   return draft;
}

/**
 * Clip a region to the scene rectangle.
 * @param {import('~/scene/target.js').Region} rect - The scene rectangle.
 * @param {number[]} [region] - The region as [x, y, width, height] in scene px; the whole rectangle when omitted.
 * @returns {import('~/scene/target.js').Region} The part of the region inside the rectangle, edges rounded to whole px.
 * @throws {MarkupError} REGION_INVALID when no area is left.
 */
export function clipToScene(rect, region) {
   if (!region) {
      return { ...rect };
   }
   /** @type {number} The left edge of the clipped region. */
   const left = Math.round(Math.max(region[0], rect.x));
   /** @type {number} The top edge of the clipped region. */
   const top = Math.round(Math.max(region[1], rect.y));
   /** @type {number} The right edge of the clipped region. */
   const right = Math.round(Math.min(region[0] + region[2], rect.x + rect.width));
   /** @type {number} The bottom edge of the clipped region. */
   const bottom = Math.round(Math.min(region[1] + region[3], rect.y + rect.height));
   if (right - left <= 0 || bottom - top <= 0) {
      throw new MarkupError('REGION_INVALID', 'The region has no area inside the scene rectangle.');
   }
   return {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
   };
}

/**
 * Run the detector on a level background, or on a region of it.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved map target.
 * @param {{ document: Document, region?: number[], signal?: AbortSignal }} options - The DOM document that creates
 * the canvas, the region [x, y, width, height] in scene px (the whole scene rectangle when omitted) and the call's
 * abort signal.
 * @param {DetectDeps} [deps] - The collaborators, injectable for tests.
 * @returns {Promise<{ draft: import('~/draft/model.js').Draft, region: import('~/scene/target.js').Region,
 * work: { width: number, height: number } }>} The detected runs in scene px, the clipped region they cover and the
 * working image size.
 * @throws {MarkupError} A background code, or REGION_INVALID.
 */
export async function detectLevelRuns(
   target,
   options,
   deps = {
      loadImage,
      detectRuns,
   },
) {
   /** @type {string} The background image path. */
   const src = requireBackground(target);
   /** @type {HTMLImageElement} The background image. */
   const image = await deps.loadImage(options.document, src);
   /** @type {import('~/scene/target.js').Region} The scene region the detector reads. */
   const region = clipToScene(target.rect, options.region);
   /** @type {number} The left edge of the crop in image px. */
   const sx = ((region.x - target.rect.x) * image.naturalWidth) / target.rect.width;
   /** @type {number} The top edge of the crop in image px. */
   const sy = ((region.y - target.rect.y) * image.naturalHeight) / target.rect.height;
   /** @type {number} The crop width in image px. */
   const sw = (region.width * image.naturalWidth) / target.rect.width;
   /** @type {number} The crop height in image px. */
   const sh = (region.height * image.naturalHeight) / target.rect.height;
   /** @type {{ width: number, height: number }} The working size. */
   const work = workSize(sw, sh);
   /** @type {HTMLCanvasElement} The canvas the crop is scaled onto. */
   const canvas = options.document.createElement('canvas');
   canvas.width = work.width;
   canvas.height = work.height;
   /** @type {CanvasRenderingContext2D} The 2D context; pixels are read back once. */
   const context = canvas.getContext('2d', { willReadFrequently: true });
   context.drawImage(image, sx, sy, sw, sh, 0, 0, work.width, work.height);
   /** @type {ImageData} The working pixels. */
   let pixels;
   try {
      pixels = context.getImageData(0, 0, work.width, work.height);
   } catch (error) {
      rethrowUnreadable(error);
   }
   /** @type {number} One grid space in working pixels. */
   const spacePx = (target.gridSize * work.width) / region.width;
   /** @type {{ runs: import('~/detect/runs.js').DetectedRun[] }} The detector's output. */
   const detected = deps.detectRuns(pixels, spacePx, options.signal);
   // Detection is synchronous, so the timer that aborts a timed-out call cannot fire until it ends; one macrotask
   // yield lets it run, and the abort is checked before the result is used.
   await new Promise((resolve) => setTimeout(resolve, 0));
   options.signal?.throwIfAborted();
   return {
      draft: toSceneRuns(detected.runs, {
         rect: region,
         workWidth: work.width,
         workHeight: work.height,
      }),
      region,
      work,
   };
}
