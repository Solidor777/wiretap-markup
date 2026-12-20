import { MarkupError } from '~/errors.js';

/**
 * Load a level background image. Foundry serves the stored path from the page's own origin. When the image does not
 * decode, one HEAD request to the same path tells a missing file from a file the browser cannot decode, so the text
 * tells the GM which one to fix.
 * @param {Document} document - The DOM document that owns the image; its window supplies `Image` and `fetch`.
 * @param {string} src - The background path as the level stores it.
 * @returns {Promise<HTMLImageElement>} The decoded image.
 * @throws {MarkupError} BACKGROUND_UNREADABLE when the image does not decode: the text says the file is missing (the
 * HEAD response is not ok, with its HTTP status), cannot be decoded (the HEAD response is ok) or could not be loaded
 * (the HEAD request itself fails).
 */
export async function loadImage(document, src) {
   /** @type {HTMLImageElement} The image element. */
   const image = new document.defaultView.Image();
   image.src = src;
   try {
      await image.decode();
   } catch {
      throw new MarkupError('BACKGROUND_UNREADABLE', await describeDecodeFailure(document.defaultView, src));
   }
   return image;
}

/**
 * Say why a background image failed to decode, from one HEAD request to its path.
 * @param {Window} view - The window whose `fetch` sends the request.
 * @param {string} src - The background path as the level stores it.
 * @returns {Promise<string>} The refusal text: missing (with the HTTP status), undecodable, or not loaded.
 */
async function describeDecodeFailure(view, src) {
   /** @type {Response} The HEAD response for the background path. */
   let response;
   try {
      response = await view.fetch(src, { method: 'HEAD' });
   } catch {
      return `The background image could not be loaded: ${src}`;
   }
   if (!response.ok) {
      return `The background image is missing (HTTP ${response.status}): ${src}`;
   }
   return `The background image could not be decoded: ${src}`;
}

/**
 * Turn the security error a browser raises when it reads the pixels of an image served from another origin into a
 * refusal; any other error is rethrown as it is.
 * @param {unknown} error - The error caught while reading pixels or encoding a canvas.
 * @returns {never} Never returns.
 * @throws {MarkupError} BACKGROUND_UNREADABLE for a `SecurityError`; the given error otherwise.
 */
export function rethrowUnreadable(error) {
   if (error?.name === 'SecurityError') {
      throw new MarkupError(
         'BACKGROUND_UNREADABLE',
         'The background image comes from another origin, so its pixels cannot be read.',
      );
   }
   throw error;
}
