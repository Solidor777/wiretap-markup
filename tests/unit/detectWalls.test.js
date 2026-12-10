import { describe, it, expect } from 'vitest';
import { clipToScene, detectLevelRuns, toSceneRuns, workSize } from '~/auto/detectWalls.js';

/** @type {object} The default background placement. */
const TEXTURES = {
   anchorX: 0.5,
   anchorY: 0.5,
   offsetX: 0,
   offsetY: 0,
   fit: 'fill',
   scaleX: 1,
   scaleY: 1,
   rotation: 0,
};

/**
 * Build a fake map target.
 * @param {string | null} src - The background path, or null for none.
 * @returns {object} A target with a 1000 x 800 scene rectangle and a grid space of 50 px.
 */
function makeTarget(src) {
   return {
      key: 'S1.L1',
      sceneId: 'S1',
      levelId: 'L1',
      level: {
         id: 'L1',
         background: { src },
         textures: { ...TEXTURES },
      },
      rect: {
         x: 250,
         y: 200,
         width: 1000,
         height: 800,
      },
      canvasSize: {
         width: 1500,
         height: 1200,
      },
      gridSize: 50,
   };
}

/**
 * Build a fake document whose canvas records its draw calls and reads pixels through the given function.
 * @param {number[][]} draws - Receives the arguments of each drawImage call, the image excluded.
 * @param {() => object} readPixels - Reads the pixels; may throw.
 * @returns {{ document: object, canvas: object }} The document and its canvas.
 */
function makeDocument(draws, readPixels) {
   /** @type {object} The fake canvas. */
   const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
         drawImage: (...call) => draws.push(call.slice(1)),
         getImageData: readPixels,
      }),
   };
   return {
      document: { createElement: () => canvas },
      canvas,
   };
}

/**
 * Read a blank white image of the given size.
 * @param {number} x - The left edge of the read.
 * @param {number} y - The top edge of the read.
 * @param {number} width - The number of pixel columns to return.
 * @param {number} height - The number of pixel rows to return.
 * @returns {object} The fake image data.
 */
function whitePixels(x, y, width, height) {
   return {
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4).fill(255),
   };
}

/**
 * Build fake collaborators over a 2000 x 1600 image.
 * @param {object} [overrides] - Collaborators to replace.
 * @returns {{ loadImage: Function, detectRuns: Function, seen: object[] }} The deps and the detector's calls.
 */
function makeDeps(overrides = {}) {
   /** @type {object[]} The detector's calls as { spacePx, signal }. */
   const seen = [];
   return {
      seen,
      loadImage: async () => ({
         naturalWidth: 2000,
         naturalHeight: 1600,
      }),
      detectRuns: (pixels, spacePx, signal) => {
         seen.push({
            spacePx,
            signal,
         });
         return { runs: [] };
      },
      ...overrides,
   };
}

describe('workSize', () => {
   it('caps the longest side at 2048 and never enlarges', () => {
      expect([
         workSize(3500, 3500),
         workSize(4096, 2048),
         workSize(1000, 800),
      ]).toEqual([
         {
            width: 2048,
            height: 2048,
         },
         {
            width: 2048,
            height: 1024,
         },
         {
            width: 1000,
            height: 800,
         },
      ]);
   });
});

describe('toSceneRuns', () => {
   it('maps working pixels onto the padded scene rectangle', () => {
      /** @type {import('~/draft/model.js').Draft} The mapped draft. */
      const draft = toSceneRuns(
         [{
            points: [
               100,
               50,
               300,
               50,
            ],
            openings: [{
               from: 40,
               to: 60,
            }],
            confidence: 'high',
         }],
         {
            rect: {
               x: 250,
               y: 200,
               width: 2000,
               height: 1000,
            },
            workWidth: 1000,
            workHeight: 500,
         },
      );
      expect(draft).toEqual({
         runs: [{
            id: 'r1',
            kind: 'wall',
            points: [
               450,
               300,
               850,
               300,
            ],
            openings: [{
               id: 'o1',
               from: 80,
               to: 120,
               kind: 'unknown',
            }],
         }],
         links: [],
         nextRun: 2,
         nextOpening: 2,
         nextLink: 1,
      });
   });

   it('scales a vertical run\'s opening by y and a horizontal run\'s by x on a working image of another aspect', () => {
      /** @type {import('~/draft/model.js').Draft} The mapped draft. */
      const draft = toSceneRuns(
         [
            {
               points: [
                  100,
                  50,
                  100,
                  450,
               ],
               openings: [{
                  from: 100,
                  to: 140,
               }],
            },
            {
               points: [
                  100,
                  50,
                  500,
                  50,
               ],
               openings: [{
                  from: 100,
                  to: 140,
               }],
            },
         ],
         {
            rect: {
               x: 0,
               y: 0,
               width: 2000,
               height: 500,
            },
            workWidth: 1000,
            workHeight: 500,
         },
      );
      expect(draft.runs.map((run) => run.openings.map((o) => [o.from, o.to]))).toEqual([
         [[
            100,
            140,
         ]],
         [[
            200,
            280,
         ]],
      ]);
   });
});

describe('clipToScene', () => {
   it('keeps the scene rectangle, clips a region and refuses one outside', () => {
      /** @type {object} The scene rectangle. */
      const rect = {
         x: 250,
         y: 200,
         width: 1000,
         height: 800,
      };
      expect(clipToScene(rect)).toEqual(rect);
      expect(clipToScene(rect, [
         100,
         300,
         400,
         2000,
      ])).toEqual({
         x: 250,
         y: 300,
         width: 250,
         height: 700,
      });
      expect(() => clipToScene(rect, [
         0,
         0,
         100,
         100,
      ])).toThrow(/^REGION_INVALID/);
   });
});

describe('detectLevelRuns', () => {
   it('crops the region from the background and passes spacePx in working pixels', async () => {
      /** @type {number[][]} The draw calls made on the fake canvas. */
      const draws = [];
      /** @type {{ document: object }} The document whose canvas the detector draws on. */
      const { document } = makeDocument(draws, whitePixels);
      /** @type {AbortController} The call's controller. */
      const controller = new AbortController();
      /** @type {ReturnType<typeof makeDeps>} The fake collaborators. */
      const deps = makeDeps();
      /** @type {Awaited<ReturnType<typeof detectLevelRuns>>} The runs, region and working size. */
      const result = await detectLevelRuns(
         makeTarget('maps/a.png'),
         {
            document,
            region: [
               250,
               200,
               500,
               400,
            ],
            signal: controller.signal,
         },
         deps,
      );
      expect(draws).toEqual([[
         0,
         0,
         1000,
         800,
         0,
         0,
         1000,
         800,
      ]]);
      expect(deps.seen).toEqual([{
         spacePx: 100,
         signal: controller.signal,
      }]);
      expect(result.region).toEqual({
         x: 250,
         y: 200,
         width: 500,
         height: 400,
      });
      expect(result.work).toEqual({
         width: 1000,
         height: 800,
      });
      expect(result.draft).toEqual({
         runs: [],
         links: [],
         nextRun: 1,
         nextOpening: 1,
         nextLink: 1,
      });
   });

   it('maps runs onto the region, not the whole scene rectangle', async () => {
      /** @type {{ document: object }} The document whose canvas the detector draws on. */
      const { document } = makeDocument([], whitePixels);
      /** @type {Awaited<ReturnType<typeof detectLevelRuns>>} The runs, region and working size. */
      const result = await detectLevelRuns(
         makeTarget('maps/a.png'),
         {
            document,
            region: [
               250,
               200,
               500,
               400,
            ],
         },
         makeDeps({
            detectRuns: () => ({
               runs: [{
                  points: [
                     0,
                     0,
                     1000,
                     0,
                  ],
                  openings: [],
               }],
            }),
         }),
      );
      expect(result.draft.runs[0].points).toEqual([
         250,
         200,
         750,
         200,
      ]);
   });

   it('refuses a level with no background before loading', async () => {
      /** @type {string[]} The collaborator calls made. */
      const calls = [];
      await expect(detectLevelRuns(
         makeTarget(null),
         { document: {} },
         makeDeps({
            loadImage: async () => {
               calls.push('loadImage');
               return {};
            },
         }),
      )).rejects.toThrow(/^NO_BACKGROUND/);
      expect(calls).toEqual([]);
   });

   it('refuses unreadable pixels with BACKGROUND_UNREADABLE', async () => {
      /** @type {{ document: object }} A fake document whose pixel read is refused. */
      const { document } = makeDocument([], () => {
         throw Object.assign(new Error('The canvas has been tainted'), { name: 'SecurityError' });
      });
      await expect(detectLevelRuns(makeTarget('maps/a.png'), { document }, makeDeps()))
         .rejects.toThrow(/^BACKGROUND_UNREADABLE: .*origin/);
   });

   it('throws when the signal aborts during detection', async () => {
      /** @type {{ document: object }} The document whose canvas the detector draws on. */
      const { document } = makeDocument([], whitePixels);
      /** @type {AbortController} The controller the timeout would abort. */
      const controller = new AbortController();
      // The abort lands on the next macrotask, which detection (synchronous) cannot see until it ends.
      setTimeout(() => controller.abort(), 0);
      await expect(detectLevelRuns(
         makeTarget('maps/a.png'),
         {
            document,
            signal: controller.signal,
         },
         makeDeps(),
      )).rejects.toThrow();
   });
});
