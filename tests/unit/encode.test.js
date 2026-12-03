import { describe, it, expect } from 'vitest';
import { encodeWithin } from '~/view/encode.js';

describe('encodeWithin', () => {
   it('shrinks until the PNG fits and reports the factor', async () => {
      /** @type {number[]} The base64 lengths the renders produce, in order. */
      const sizes = [
         1_200_000,
         1_000_000,
         870_000,
      ];
      /** @type {number[]} The factors the renders were asked for. */
      const factors = [];
      /**
       * Render a fake canvas.
       * @param {number} factor - The requested factor.
       * @returns {{ toDataURL: () => string }} A canvas stub.
       */
      const render = (factor) => {
         factors.push(factor);
         return { toDataURL: () => 'data:image/png;base64,' + 'A'.repeat(sizes.shift()) };
      };
      /** @type {{ data: string, factor: number }} The encoded view. */
      const out = await encodeWithin(render);
      expect([
         out.data.length,
         out.factor,
      ]).toEqual([
         870_000,
         0.85 * 0.85,
      ]);
      expect(factors).toEqual([
         1,
         0.85,
         0.85 * 0.85,
      ]);
      expect(out.data.startsWith('data:')).toBe(false);
   });

   it('refuses after six renders that do not fit', async () => {
      /** @type {number} The render count. */
      let calls = 0;
      /**
       * Render a canvas that is always too large.
       * @returns {{ toDataURL: () => string }} A canvas stub.
       */
      const render = () => {
         calls += 1;
         return { toDataURL: () => 'data:image/png;base64,' + 'A'.repeat(900_000) };
      };
      await expect(encodeWithin(render)).rejects.toThrow(/^VIEW_TOO_LARGE/);
      expect(calls).toBe(6);
   });
});
