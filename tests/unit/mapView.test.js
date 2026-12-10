import { describe, it, expect, vi } from 'vitest';
import { mapViewHandler, mapViewTool } from '~/tools/mapView.js';
import { MARKUP_TOOLS } from '~/tools/index.js';
import { createDraftStore } from '~/draft/store.js';
import { MarkupError } from '~/errors.js';

/** @type {{ marker: string }} What the fake core view returns. */
const RESULT = { marker: 'core' };

/**
 * Build a draft with one wall run holding one door, and one stairs link.
 * @returns {object} The draft: run `r1` with opening `o1`, link `k1`.
 */
function makeDraft() {
   return {
      runs: [{
         id: 'r1',
         kind: 'wall',
         points: [
            300,
            300,
            600,
            300,
         ],
         openings: [{
            id: 'o1',
            from: 100,
            to: 150,
            kind: 'door',
         }],
      }],
      links: [{
         id: 'k1',
         kind: 'stairs',
         points: [
            100,
            100,
            200,
            100,
            150,
            200,
         ],
         levels: [
            'L1',
            'L2',
         ],
      }],
      nextRun: 2,
      nextOpening: 2,
      nextLink: 2,
   };
}

/** @type {{ toImage: Function, region: number[], scale: number }} A transform at half size with label margins. */
const TRANSFORM = {
   toImage: (x, y) => [
      x / 2 + 44,
      y / 2 + 20,
   ],
   region: [
      0,
      0,
      2000,
      1600,
   ],
   scale: 0.5,
};

/**
 * Build a recording fake of the 2D context calls the draft layer makes.
 * @returns {{ context: object, strokes: object[], texts: string[] }} The fake context, each stroke it recorded (its
 * style, width, image points and whether the path was closed) and each text it filled, in order.
 */
function recordingContext() {
   /** @type {object[]} The strokes, in order. */
   const strokes = [];
   /** @type {string[]} The filled texts, in order. */
   const texts = [];
   /** @type {number[][]} The points of the current path. */
   let path = [];
   /** @type {boolean} Whether the current path was closed. */
   let closed = false;
   /** @type {object} The fake context. */
   const context = {
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: '',
      textBaseline: '',
      beginPath() {
         path = [];
         closed = false;
      },
      moveTo(x, y) {
         path.push([
            x,
            y,
         ]);
      },
      lineTo(x, y) {
         path.push([
            x,
            y,
         ]);
      },
      closePath() {
         closed = true;
      },
      stroke() {
         strokes.push({
            strokeStyle: context.strokeStyle,
            lineWidth: context.lineWidth,
            points: path.map((point) => [...point]),
            closed,
         });
      },
      fillRect() {},
      fillText(text) {
         texts.push(String(text));
      },
      measureText: () => ({ width: 10 }),
      save() {},
      restore() {},
   };
   return {
      context,
      strokes,
      texts,
   };
}

/**
 * Build fake deps whose store holds the draft of level L1 of scene S1.
 * @returns {{ resolve: Function, store: ReturnType<typeof createDraftStore> }} A fixed target resolver and
 * the store.
 */
function makeDeps() {
   /** @type {ReturnType<typeof createDraftStore>} The draft store. */
   const store = createDraftStore();
   store.set('S1.L1', makeDraft());
   return {
      resolve: () => ({
         key: 'S1.L1',
         sceneId: 'S1',
         levelId: 'L1',
         scene: {
            id: 'S1',
            walls: [],
         },
         level: {
            id: 'L1',
            background: { src: 'maps/a.png' },
            textures: {
               anchorX: 0.5,
               anchorY: 0.5,
               offsetX: 0,
               offsetY: 0,
               fit: 'fill',
               scaleX: 1,
               scaleY: 1,
               rotation: 0,
            },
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
      }),
      store,
   };
}

/**
 * Build a fake Wiretap context whose core view resolves to `RESULT`.
 * @returns {{ core: { viewScene: Function } }} A context holding only a mocked core view.
 */
function makeCtx() {
   return { core: { viewScene: vi.fn(async () => RESULT) } };
}

describe('map_view on the core view', () => {
   it('calls ctx.core.viewScene with the target ids, no core overlay, no tiles and a draw callback', async () => {
      /** @type {{ core: { viewScene: Function } }} The context. */
      const ctx = makeCtx();
      /** @type {unknown} What the handler returns. */
      const result = await mapViewHandler({
         scene: 'S1',
         level: 'L1',
         area: 'nw',
      }, ctx, makeDeps());
      expect(ctx.core.viewScene).toHaveBeenCalledTimes(1);
      /** @type {[object, { draw?: Function }]} The arguments core was called with. */
      const [args, options] = ctx.core.viewScene.mock.calls[0];
      expect(args).toEqual({
         scene: 'S1',
         level: 'L1',
         area: 'nw',
         overlays: [],
         tiles: 'none',
      });
      expect(typeof options.draw).toBe('function');
      expect(result).toBe(RESULT);
   });

   it('the walls overlay is core\'s walls overlay, with no draw', async () => {
      /** @type {{ core: { viewScene: Function } }} The context. */
      const ctx = makeCtx();
      await mapViewHandler({
         region: [
            0,
            0,
            500,
            400,
         ],
         overlay: 'walls',
      }, ctx, makeDeps());
      expect(ctx.core.viewScene).toHaveBeenCalledTimes(1);
      /** @type {[object, object]} The arguments core was called with. */
      const [args, options] = ctx.core.viewScene.mock.calls[0];
      expect(args).toEqual({
         scene: 'S1',
         level: 'L1',
         region: [
            0,
            0,
            500,
            400,
         ],
         overlays: ['walls'],
         tiles: 'none',
      });
      expect(options).toEqual({});
   });

   it('overlay none passes no overlay and no draw', async () => {
      /** @type {{ core: { viewScene: Function } }} The context. */
      const ctx = makeCtx();
      await mapViewHandler({ overlay: 'none' }, ctx, makeDeps());
      expect(ctx.core.viewScene).toHaveBeenCalledTimes(1);
      /** @type {[object, object]} The arguments core was called with. */
      const [args, options] = ctx.core.viewScene.mock.calls[0];
      expect(args.overlays).toEqual([]);
      expect(options).toEqual({});
   });

   it('the draw callback paints the stored draft of the level', async () => {
      /** @type {{ core: { viewScene: Function } }} The context. */
      const ctx = makeCtx();
      await mapViewHandler({}, ctx, makeDeps());
      /** @type {{ draw: Function }} The options core was called with. */
      const options = ctx.core.viewScene.mock.calls[0][1];
      /** @type {{ context: object, texts: string[] }} The recording context. */
      const fake = recordingContext();
      await options.draw(fake.context, TRANSFORM);
      expect(fake.texts).toEqual(expect.arrayContaining([
         'r1',
         'o1',
         'k1',
      ]));
   });

   it('resolves the target first: SCENE_NOT_FOUND reaches the agent and core is not called', async () => {
      /** @type {{ core: { viewScene: Function } }} The context. */
      const ctx = makeCtx();
      /** @type {{ resolve: Function, store: object }} Deps whose resolve refuses the scene. */
      const deps = {
         ...makeDeps(),
         resolve: () => {
            throw new MarkupError('SCENE_NOT_FOUND', 'No scene S9.');
         },
      };
      await expect(mapViewHandler({ scene: 'S9' }, ctx, deps)).rejects.toThrow(/^SCENE_NOT_FOUND/);
      expect(ctx.core.viewScene).not.toHaveBeenCalled();
   });

   it('keeps its arguments and a read-only DOM definition, registered first', () => {
      expect(Object.keys(mapViewTool.definition.inputSchema.properties)).toEqual([
         'scene',
         'level',
         'area',
         'region',
         'overlay',
      ]);
      expect(mapViewTool.definition).toMatchObject({
         name: 'map_view',
         requires: 'dom',
         mutates: false,
      });
      expect(MARKUP_TOOLS[0]).toBe(mapViewTool);
   });
});
