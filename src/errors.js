/**
 * A refusal of this module. The message starts with the code so it survives Wiretap's cut of a non-Wiretap error
 * message to 256 UTF-8 bytes and still tells the agent what went wrong.
 */
export class MarkupError extends Error {
   /**
    * Create a refusal.
    * @param {string} code - The short upper-case code, such as `NO_BACKGROUND`.
    * @param {string} text - The short explanation that follows the code.
    */
   constructor(code, text) {
      super(`${code}: ${text}`);
      /** @type {string} The refusal code. */
      this.code = code;
   }
}
