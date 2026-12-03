/** @type {string} The prefix of every line this module logs. */
const PREFIX = 'wiretap-markup |';

/**
 * Write a warning line to the browser console. This is the module's one console sink.
 * @param {string} text - The warning text.
 * @returns {void}
 */
export function warn(text) {
   console.warn(`${PREFIX} ${text}`);
}
