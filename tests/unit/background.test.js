import { describe, it, expect, vi } from 'vitest';
import { MarkupError } from '~/errors.js';
import { loadImage } from '~/scene/background.js';

/**
 * An image element whose decode always fails, as a browser's does for a missing or broken file.
 */
class BrokenImage {
   /** @type {string} The path the image loads. */
   src = '';

   /**
    * Fail to decode the image.
    * @returns {Promise<void>} A promise that rejects.
    */
   decode() {
      return Promise.reject(new Error('The source image cannot be decoded.'));
   }
}

/**
 * Build a fake DOM document whose window supplies the broken image and the given fetch.
 * @param {Function} fetch - The window's fetch.
 * @returns {object} A document with a `defaultView` holding `Image` and `fetch`.
 */
function fakeDocument(fetch) {
   return {
      defaultView: {
         Image: BrokenImage,
         fetch,
      },
   };
}

/**
 * Load an image that does not decode and return the refusal.
 * @param {Function} fetch - The window's fetch.
 * @param {string} src - The background path.
 * @returns {Promise<unknown>} The error loadImage rejected with.
 */
function refusal(fetch, src) {
   return loadImage(fakeDocument(fetch), src).then(
      () => {
         throw new Error('loadImage resolved');
      },
      (error) => error,
   );
}

describe('loadImage', () => {
   it('names a missing file with its HTTP status', async () => {
      const fetch = vi.fn(async () => ({
         ok: false,
         status: 404,
      }));
      const error = await refusal(fetch, 'maps/a.webp');
      expect(error).toBeInstanceOf(MarkupError);
      expect(error).toMatchObject({
         code: 'BACKGROUND_UNREADABLE',
         message: 'BACKGROUND_UNREADABLE: The background image is missing (HTTP 404): maps/a.webp',
      });
   });

   it('names a file that is there but does not decode', async () => {
      const fetch = vi.fn(async () => ({
         ok: true,
         status: 200,
      }));
      const error = await refusal(fetch, 'maps/a.webp');
      expect(error).toMatchObject({
         code: 'BACKGROUND_UNREADABLE',
         message: 'BACKGROUND_UNREADABLE: The background image could not be decoded: maps/a.webp',
      });
   });

   it('keeps the load text when the HEAD request fails', async () => {
      const fetch = vi.fn(async () => {
         throw new TypeError('Failed to fetch');
      });
      const error = await refusal(fetch, 'maps/a.webp');
      expect(error).toMatchObject({
         code: 'BACKGROUND_UNREADABLE',
         message: 'BACKGROUND_UNREADABLE: The background image could not be loaded: maps/a.webp',
      });
   });

   it('sends one HEAD request to the stored path', async () => {
      const fetch = vi.fn(async () => ({
         ok: false,
         status: 404,
      }));
      await refusal(fetch, 'worlds/w/My Map.webp?v=2');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith('worlds/w/My Map.webp?v=2', { method: 'HEAD' });
   });
});
