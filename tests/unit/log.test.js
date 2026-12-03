import { describe, it, expect, vi } from 'vitest';
import { warn } from '~/log.js';

describe('warn', () => {
   it('writes the module id, a bar and the text with console.warn', () => {
      /** @type {import('vitest').MockInstance} The console.warn spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      warn('a problem');
      expect(spy).toHaveBeenCalledExactlyOnceWith('wiretap-markup | a problem');
      spy.mockRestore();
   });
});
