import { describe, it, expect } from 'vitest';
import { mapDraftHandler, mapDraftTool, summarize, toSceneRuns, workSize } from '~/tools/mapDraft.js';
import { MARKUP_TOOLS } from '~/tools/index.js';
import { createDraftStore } from '~/draft/store.js';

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
 * @returns {object} A target with a 1000 x 800 scene rectangle.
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
      expect(draft.runs[0]).toEqual({
         id: 'r1',
         kind: 'wall',
         points: [
            450,
            300,
            850,
            300,
         ],
         confidence: 'high',
         openings: [{
            id: 'o1',
            from: 80,
            to: 120,
            kind: 'unknown',
         }],
      });
      expect([
         draft.source,
         draft.nextRun,
         draft.nextOpening,
      ]).toEqual([
         'draft',
         2,
         2,
      ]);
   });
});

describe('summarize', () => {
   it('reports counts and the share of length in confident runs', () => {
      /** @type {import('~/draft/model.js').Draft} A draft of a 300 px high run and a 100 px low run. */
      const draft = toSceneRuns(
         [
            {
               points: [
                  0,
                  0,
                  300,
                  0,
               ],
               openings: [{
                  from: 10,
                  to: 20,
               }],
               confidence: 'high',
            },
            {
               points: [
                  0,
                  10,
                  100,
                  10,
               ],
               openings: [],
               confidence: 'low',
            },
         ],
         {
            rect: {
               x: 0,
               y: 0,
               width: 1000,
               height: 1000,
            },
            workWidth: 1000,
            workHeight: 1000,
         },
      );
      expect(summarize(draft)).toEqual({
         runs: 2,
         openings: 1,
         high: 1,
         low: 1,
         sure: 0.75,
      });
      expect(summarize(toSceneRuns([], {
         rect: {
            x: 0,
            y: 0,
            width: 1,
            height: 1,
         },
         workWidth: 1,
         workHeight: 1,
      })))
         .toEqual({
            runs: 0,
            openings: 0,
            high: 0,
            low: 0,
            sure: 0,
         });
   });
});

describe('map_draft', () => {
   it('refuses a level with no background before drawing', async () => {
      /** @type {string[]} The names of the calls made. */
      const calls = [];
      await expect(mapDraftHandler({}, { dom: { document: {} } }, {
         resolve: () => {
            calls.push('resolve');
            return makeTarget(null);
         },
         store: createDraftStore(),
         loadImage: async () => {
            calls.push('loadImage');
            return {};
         },
      })).rejects.toThrow(/^NO_BACKGROUND/);
      expect(calls).toEqual(['resolve']);
   });

   it('keeps an empty draft for a blank image and reports the working size', async () => {
      /** @type {number[][]} The draw calls made on the fake canvas. */
      const draws = [];
      /** @type {object} A fake canvas that returns a blank white image. */
      const canvas = {
         width: 0,
         height: 0,
         getContext: () => ({
            drawImage: (...call) => draws.push(call.slice(1)),
            getImageData: (x, y, width, height) => ({
               width,
               height,
               data: new Uint8ClampedArray(width * height * 4).fill(255),
            }),
         }),
      };
      /** @type {ReturnType<typeof createDraftStore>} The draft store. */
      const store = createDraftStore();
      /** @type {object} The summary the handler returns. */
      const out = await mapDraftHandler({}, { dom: { document: { createElement: () => canvas } } }, {
         resolve: () => makeTarget('maps/a.png'),
         store,
         loadImage: async () => ({
            naturalWidth: 4000,
            naturalHeight: 3200,
         }),
      });
      expect(out).toEqual({
         runs: 0,
         openings: 0,
         high: 0,
         low: 0,
         sure: 0,
         work: [
            2048,
            1638,
         ],
      });
      expect(draws).toEqual([[
         0,
         0,
         2048,
         1638,
      ]]);
      expect(store.get('S1.L1')).toMatchObject({
         source: 'draft',
         runs: [],
      });
   });

   it('is registered second with a read-only DOM definition that takes timeoutMs', () => {
      expect(MARKUP_TOOLS.map((tool) => tool.definition.name)).toEqual([
         'map_view',
         'map_draft',
         'map_edit',
         'map_check',
         'map_commit',
      ]);
      expect(mapDraftTool.definition).toMatchObject({
         name: 'map_draft',
         requires: 'dom',
         mutates: false,
      });
      expect(mapDraftTool.definition.inputSchema.properties.timeoutMs).toEqual({
         type: 'integer',
         minimum: 1000,
         maximum: 60000,
      });
   });
});

/**
 * Build the fake deps and context of a draft run over a blank white image.
 * @param {ReturnType<typeof createDraftStore>} store - The draft store.
 * @param {() => object} readPixels - Reads the pixels; may throw.
 * @param {AbortSignal} [signal] - The call's abort signal.
 * @returns {{ args: object, ctx: object, deps: object }} The arguments to pass to the handler.
 */
function makeRun(store, readPixels, signal) {
   /** @type {object} A fake canvas whose pixel read is the given function. */
   const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
         drawImage: () => {},
         getImageData: readPixels,
      }),
   };
   return {
      args: {},
      ctx: {
         dom: { document: { createElement: () => canvas } },
         signal,
      },
      deps: {
         resolve: () => makeTarget('maps/a.png'),
         store,
         loadImage: async () => ({
            naturalWidth: 400,
            naturalHeight: 320,
         }),
      },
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

describe('map_draft abort and unreadable pixels', () => {
   it('does not save a draft when the call is aborted while detection runs', async () => {
      /** @type {ReturnType<typeof createDraftStore>} The draft store. */
      const store = createDraftStore();
      /** @type {AbortController} The controller the timeout would abort. */
      const controller = new AbortController();
      // The abort lands on the next macrotask, which detection (synchronous) cannot see until it ends.
      setTimeout(() => controller.abort(), 0);
      /** @type {{ args: object, ctx: object, deps: object }} The handler arguments. */
      const run = makeRun(store, whitePixels, controller.signal);
      await expect(mapDraftHandler(run.args, run.ctx, run.deps)).rejects.toThrow();
      expect(store.get('S1.L1')).toBeUndefined();
   });

   it('refuses a background whose pixels cannot be read with BACKGROUND_UNREADABLE', async () => {
      /** @type {{ args: object, ctx: object, deps: object }} The handler arguments. */
      const run = makeRun(createDraftStore(), () => {
         throw Object.assign(new Error('The canvas has been tainted'), { name: 'SecurityError' });
      });
      await expect(mapDraftHandler(run.args, run.ctx, run.deps)).rejects.toThrow(/^BACKGROUND_UNREADABLE: .*origin/);
   });
});

describe('toSceneRuns with a working image of another aspect', () => {
   it('scales a vertical run\'s opening by y and a horizontal run\'s by x', () => {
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
               confidence: 'high',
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
               confidence: 'high',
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
