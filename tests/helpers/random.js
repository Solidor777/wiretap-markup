/**
 * Seeded random numbers for tests, so random fixtures repeat on every run.
 */

/**
 * Make a seeded pseudo-random number generator. Algorithm: mulberry32 (Tommy Ettinger, public domain), a 32-bit
 * state advanced by a fixed odd step and mixed by two multiply-xorshift rounds.
 * @param {number} seed - The starting state.
 * @returns {() => number} A function that returns the next number in [0, 1).
 */
export function mulberry32(seed) {
   /** @type {number} The generator state. */
   let t = seed >>> 0;
   return () => {
      t = (t + 0x6D2B79F5) >>> 0;
      /** @type {number} The mixed value. */
      let r = Math.imul(t ^ (t >>> 15), t | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
   };
}
