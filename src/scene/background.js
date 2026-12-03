import { MarkupError } from '~/errors.js';

/**
 * Load a level background image. Foundry serves the stored path from the page's own origin.
 * @param {Document} document - The DOM document that owns the image.
 * @param {string} src - The background path as the level stores it.
 * @returns {Promise<HTMLImageElement>} The decoded image.
 * @throws {MarkupError} BACKGROUND_UNREADABLE when the image fails to load or decode.
 */
export async function loadImage(document, src) {
   /** @type {HTMLImageElement} The image element. */
   const image = new document.defaultView.Image();
   image.src = src;
   try {
      await image.decode();
   } catch {
      throw new MarkupError('BACKGROUND_UNREADABLE', `The background image could not be loaded: ${src}`);
   }
   return image;
}
