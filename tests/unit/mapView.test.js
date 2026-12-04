import { describe, it, expect } from 'vitest';
import { mapViewHandler, mapViewTool } from '~/tools/mapView.js';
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
 * @returns {object} A target with a 1000 x 800 scene rectangle and two walls.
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
      scene: {
         walls: [
            {
               levels: new Set(),
               c: [
                  300,
                  300,
                  600,
                  300,
               ],
               move: 20,
               sight: 20,
               light: 20,
               door: 0,
            },
            {
               levels: new Set(['L2']),
               c: [
                  300,
                  300,
                  600,
                  300,
               ],
               move: 20,
               sight: 20,
               light: 20,
               door: 0,
            },
         ],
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
 * Build fake deps and a recorder of their calls.
 * @param {string | null} src - The background path of the target.
 * @returns {{ deps: object, calls: string[] }} The deps and the names of the calls made.
 */
function makeDeps(src = 'maps/a.png') {
   /** @type {string[]} The names of the calls made, in order. */
   const calls = [];
   /** @type {ReturnType<typeof createDraftStore>} The draft store. */
   const store = createDraftStore();
   store.set('S1.L1', {
      runs: [
         {
            id: 'r1',
            kind: 'wall',
            points: [
               300,
               300,
               600,
               300,
            ],
            openings: [],
         },
         {
            id: 'r2',
            kind: 'wall',
            points: [
               1400,
               1100,
               1450,
               1100,
            ],
            openings: [],
         },
      ],
   });
   return {
      calls,
      deps: {
         resolve: () => {
            calls.push('resolve');
            return makeTarget(src);
         },
         store,
         loadImage: async () => {
            calls.push('loadImage');
            return {};
         },
         drawView: () => {
            calls.push('drawView');
            return { toDataURL: () => 'data:image/png;base64,QUJD' };
         },
         encodeWithin: async (render) => {
            calls.push('encodeWithin');
            render(1);
            return {
               data: 'QUJD',
               factor: 0.5,
            };
         },
      },
   };
}

/** @type {object} A fake Wiretap context. */
const ctx = {
   dom: { document: {} },
   shape: {
      images: (result, images) => ({
         result,
         images,
      }),
   },
};

describe('map_view', () => {
   it('returns the result fields and one PNG image through ctx.shape.images', async () => {
      /** @type {{ deps: object, calls: string[] }} The fake deps. */
      const { deps } = makeDeps();
      /** @type {{ result: object, images: object[] }} The shaped result. */
      const out = await mapViewHandler({}, ctx, deps);
      expect(out.images).toEqual([{
         data: 'QUJD',
         mimeType: 'image/png',
      }]);
      expect(out.result).toEqual({
         scene: 'S1',
         level: 'L1',
         region: [
            250,
            200,
            1000,
            800,
         ],
         scale: 2,
         step: 100,
         overlay: 'draft',
         shown: 1,
      });
   });

   it('counts the walls of the level for the walls overlay', async () => {
      /** @type {{ deps: object }} The fake deps. */
      const { deps } = makeDeps();
      /** @type {{ result: object }} The shaped result. */
      const out = await mapViewHandler({ overlay: 'walls' }, ctx, deps);
      expect(out.result).toMatchObject({
         overlay: 'walls',
         shown: 1,
      });
      expect((await mapViewHandler({ overlay: 'none' }, ctx, deps)).result.shown).toBe(0);
   });

   it('refuses a level with no background before loading anything', async () => {
      /** @type {{ deps: object, calls: string[] }} The fake deps with no background. */
      const { deps, calls } = makeDeps(null);
      await expect(mapViewHandler({}, ctx, deps)).rejects.toThrow(/^NO_BACKGROUND/);
      expect(calls).toEqual(['resolve']);
   });

   it('is registered first in the tools list with a read-only DOM definition', () => {
      expect(MARKUP_TOOLS.map((tool) => tool.definition.name)).toEqual([
         'map_view',
         'map_edit',
         'map_check',
         'map_commit',
         'map_auto_walls',
      ]);
      expect(mapViewTool.definition).toMatchObject({
         name: 'map_view',
         requires: 'dom',
         mutates: false,
      });
      expect(mapViewTool.handler).toBe(mapViewHandler);
   });
});

describe('map_view unreadable pixels', () => {
   it('refuses a tainted canvas with BACKGROUND_UNREADABLE', async () => {
      /** @type {{ deps: object }} The fake deps. */
      const { deps } = makeDeps();
      deps.drawView = () => ({
         toDataURL: () => {
            throw Object.assign(new Error('The canvas has been tainted'), { name: 'SecurityError' });
         },
      });
      deps.encodeWithin = async (render) => {
         render(1).toDataURL('image/png');
      };
      await expect(mapViewHandler({}, ctx, deps)).rejects.toThrow(/^BACKGROUND_UNREADABLE: .*origin/);
   });
});
