import { describe, it, expect } from 'vitest';
import { MarkupError } from '~/errors.js';

describe('MarkupError', () => {
   it('carries its code and starts its message with the code', () => {
      const error = new MarkupError('NO_BACKGROUND', 'the level has no background image');
      expect(error).toBeInstanceOf(Error);
      expect(error.code).toBe('NO_BACKGROUND');
      expect(error.message).toBe('NO_BACKGROUND: the level has no background image');
   });
});
