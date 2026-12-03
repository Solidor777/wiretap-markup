import { describe, it, expect } from 'vitest';
import { requireBackground, resolveTarget } from '~/scene/target.js';

/** @type {object} The default background placement. */
const DEFAULT_TEXTURES = {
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
 * Build a fake level.
 * @param {object} [over] - Fields to override on the level.
 * @returns {object} A level with a background and the default placement.
 */
function makeLevel(over = {}) {
   return {
      id: 'L1',
      background: { src: 'maps/a.png' },
      textures: { ...DEFAULT_TEXTURES },
      ...over,
   };
}

/**
 * Build a fake environment with one scene and one level.
 * @param {object} [level] - The level that is the scene's initial level.
 * @returns {object} An environment whose viewed scene holds the level.
 */
function makeEnv(level = makeLevel()) {
   /** @type {object} A scene with 50 px spaces, a padded canvas and one level. */
   const scene = {
      id: 'S1',
      initialLevel: level,
      levels: new Map([[
         'L1',
         level,
      ]]),
      grid: { units: 'ft' },
      dimensions: {
         sceneX: 250,
         sceneY: 200,
         sceneWidth: 1000,
         sceneHeight: 800,
         size: 50,
         distance: 5,
         width: 1500,
         height: 1200,
      },
   };
   return {
      game: {
         scenes: {
            get: (id) => (id === 'S1' ? scene : undefined),
            viewed: scene,
         },
      },
   };
}

describe('resolveTarget', () => {
   it('defaults to the viewed scene and its initial level', () => {
      expect(resolveTarget({}, makeEnv())).toMatchObject({
         sceneId: 'S1',
         levelId: 'L1',
         key: 'S1.L1',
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
         distance: 5,
         units: 'ft',
      });
   });

   it('refuses an unknown scene id and an unknown level id', () => {
      expect(() => resolveTarget({ scene: 'nope' }, makeEnv())).toThrow(/^SCENE_NOT_FOUND/);
      expect(() => resolveTarget({ level: 'nope' }, makeEnv())).toThrow(/^LEVEL_NOT_FOUND/);
   });

   it('refuses no viewed scene and no scene argument', () => {
      /** @type {object} An environment with no viewed scene. */
      const env = { game: { scenes: {
         get: () => undefined,
         viewed: null,
      } } };
      expect(() => resolveTarget({}, env)).toThrow(/^SCENE_NOT_FOUND/);
   });
});

describe('requireBackground', () => {
   it('returns the background src for the default placement', () => {
      expect(requireBackground(resolveTarget({}, makeEnv()))).toBe('maps/a.png');
   });

   it('refuses a missing background', () => {
      /** @type {object} A target with no background. */
      const target = resolveTarget({}, makeEnv(makeLevel({ background: { src: '' } })));
      expect(() => requireBackground(target)).toThrow(/^NO_BACKGROUND/);
   });

   it.each([
      [
         'anchorX',
         0.4,
      ],
      [
         'anchorY',
         0.4,
      ],
      [
         'offsetX',
         3,
      ],
      [
         'offsetY',
         3,
      ],
      [
         'fit',
         'cover',
      ],
      [
         'scaleX',
         2,
      ],
      [
         'scaleY',
         2,
      ],
      [
         'rotation',
         90,
      ],
   ])('refuses a changed %s', (field, value) => {
      /** @type {object} A target with one changed placement field. */
      const target = resolveTarget({}, makeEnv(makeLevel({ textures: {
         ...DEFAULT_TEXTURES,
         [field]: value,
      } })));
      expect(() => requireBackground(target)).toThrow(/^BACKGROUND_TRANSFORMED/);
   });
});
