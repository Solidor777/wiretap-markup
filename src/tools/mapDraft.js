import { createDraft } from '~/draft/model.js';
import { polylineLength } from '~/draft/geometry.js';
import { draftStore } from '~/draft/store.js';
import { detectRuns } from '~/detect/detect.js';
import { loadImage } from '~/scene/background.js';
import { requireBackground, resolveTarget } from '~/scene/target.js';
import { LEVEL_ARG, SCENE_ARG } from '~/tools/args.js';

/**
 * @typedef {object} MapDraftDeps
 * @property {typeof resolveTarget} resolve - Resolves the scene and level.
 * @property {{ set: Function }} store - The draft store.
 * @property {typeof loadImage} loadImage - Loads the background image.
 */

/** @type {number} The longest side of the detector's working image in pixels. */
export const DRAFT_WORK_MAX_SIDE = 2048;

/** @type {number} The decimal factor that rounds an offset to 0.1 px. */
const OFFSET_PRECISION = 10;

/** @type {number} The decimal factor that rounds the confident share to 2 places. */
const SHARE_PRECISION = 100;

/** @type {{ definition: object, handler: Function }} The `map_draft` tool; its handler is set below. */
export const mapDraftTool = {
   definition: {
      name: 'map_draft',
      version: '1.0.0',
      description: 'Draft long straight walls and the gaps in them from the level background; replaces the working '
         + 'draft. Writes nothing to the scene.',
      requires: 'dom',
      mutates: false,
      inputSchema: {
         type: 'object',
         properties: {
            scene: SCENE_ARG,
            level: LEVEL_ARG,
            timeoutMs: {
               type: 'integer',
               minimum: 1000,
               maximum: 60000,
            },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Size the detector's working image: the longest side is at most `DRAFT_WORK_MAX_SIDE`, the aspect is kept and the
 * image is never enlarged.
 * @param {number} naturalWidth - The background image width in pixels.
 * @param {number} naturalHeight - The background image height in pixels.
 * @returns {{ width: number, height: number }} The working size in whole pixels.
 */
export function workSize(naturalWidth, naturalHeight) {
   /** @type {number} The factor that brings the longest side to the cap; 1 when it already fits. */
   const factor = Math.min(1, DRAFT_WORK_MAX_SIDE / Math.max(naturalWidth, naturalHeight));
   return {
      width: Math.round(naturalWidth * factor),
      height: Math.round(naturalHeight * factor),
   };
}

/**
 * Map detected runs from working-image pixels onto the scene rectangle (padding offset included).
 * @param {import('~/detect/runs.js').DetectedRun[]} runs - The detector's runs in working pixels.
 * @param {{ rect: { x: number, y: number, width: number, height: number }, workWidth: number,
 * workHeight: number }} frame - The scene rectangle and the working image size.
 * @returns {import('~/draft/model.js').Draft} A draft whose source is `draft`. Run ids count from r1 and opening ids
 * from o1; openings have the kind `unknown` and points are integers.
 */
export function toSceneRuns(runs, frame) {
   /** @type {number} Scene px per working px along x; opening offsets use it too, since the aspect is kept. */
   const scaleX = frame.rect.width / frame.workWidth;
   /** @type {number} Scene px per working px along y. */
   const scaleY = frame.rect.height / frame.workHeight;
   /** @type {import('~/draft/model.js').Draft} The draft being built. */
   const draft = createDraft('draft');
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
            from: Math.round(opening.from * scaleX * OFFSET_PRECISION) / OFFSET_PRECISION,
            to: Math.round(opening.to * scaleX * OFFSET_PRECISION) / OFFSET_PRECISION,
            kind: 'unknown',
         };
      });
      draft.runs.push({
         id: `r${draft.nextRun}`,
         kind: 'wall',
         points,
         confidence: run.confidence,
         openings,
      });
      draft.nextRun += 1;
   }
   return draft;
}

/**
 * Summarize a draft for the agent.
 * @param {import('~/draft/model.js').Draft} draft - The draft to count and measure.
 * @returns {{ runs: number, openings: number, high: number, low: number, sure: number }} The counts, and `sure`: the
 * share of the total run length that lies in high-confidence runs (two decimals; 0 for no runs).
 */
export function summarize(draft) {
   /** @type {number} The total run length. */
   let total = 0;
   /** @type {number} The run length in high-confidence runs. */
   let sure = 0;
   /** @type {number} The number of high-confidence runs. */
   let high = 0;
   /** @type {number} The number of openings. */
   let openings = 0;
   for (const run of draft.runs) {
      /** @type {number} This run's length. */
      const length = polylineLength(run.points);
      total += length;
      openings += run.openings.length;
      if (run.confidence === 'high') {
         high += 1;
         sure += length;
      }
   }
   return {
      runs: draft.runs.length,
      openings,
      high,
      low: draft.runs.length - high,
      sure: total > 0 ? Math.round((sure / total) * SHARE_PRECISION) / SHARE_PRECISION : 0,
   };
}

/**
 * Run the detector on the level background and keep the result as the working draft.
 * @param {{ scene?: string, level?: string, timeoutMs?: number }} args - The tool arguments; `timeoutMs` is read by
 * Wiretap, not here.
 * @param {{ dom: { document: Document }, signal?: AbortSignal }} ctx - The Wiretap handler context.
 * @param {MapDraftDeps} [deps] - The collaborators, injectable for tests.
 * @returns {Promise<object>} The draft summary and the working size `work`: [width, height].
 */
export async function mapDraftHandler(
   args,
   ctx,
   deps = {
      resolve: resolveTarget,
      store: draftStore,
      loadImage,
   },
) {
   /** @type {import('~/scene/target.js').MapTarget} The target level. */
   const target = deps.resolve(args);
   /** @type {string} The background image path. */
   const src = requireBackground(target);
   /** @type {HTMLImageElement} The background image. */
   const image = await deps.loadImage(ctx.dom.document, src);
   /** @type {{ width: number, height: number }} The working size. */
   const work = workSize(image.naturalWidth, image.naturalHeight);
   /** @type {HTMLCanvasElement} The canvas the image is scaled onto. */
   const canvas = ctx.dom.document.createElement('canvas');
   canvas.width = work.width;
   canvas.height = work.height;
   /** @type {CanvasRenderingContext2D} The 2D context; pixels are read back once. */
   const context = canvas.getContext('2d', { willReadFrequently: true });
   context.drawImage(image, 0, 0, work.width, work.height);
   /** @type {ImageData} The working pixels. */
   const pixels = context.getImageData(0, 0, work.width, work.height);
   /** @type {number} One grid space in working pixels. */
   const spacePx = (target.gridSize * work.width) / target.rect.width;
   /** @type {{ runs: import('~/detect/runs.js').DetectedRun[] }} The detector's output. */
   const detected = detectRuns(pixels, spacePx, ctx.signal);
   /** @type {import('~/draft/model.js').Draft} The new working draft. */
   const draft = toSceneRuns(detected.runs, {
      rect: target.rect,
      workWidth: work.width,
      workHeight: work.height,
   });
   deps.store.set(target.key, draft);
   return {
      ...summarize(draft),
      work: [
         work.width,
         work.height,
      ],
   };
}

mapDraftTool.handler = mapDraftHandler;
