import { describe, it, expect } from 'vitest';
import { createDraftStore, draftKey, draftStore } from '~/draft/store.js';
import { createDraft } from '~/draft/model.js';

describe('draft store', () => {
   it('builds the key from the scene and level ids', () => {
      expect(draftKey('scene1', 'level1')).toBe('scene1.level1');
   });

   it('drafts of two scene and level keys stay apart', () => {
      const store = createDraftStore();
      const first = createDraft('trace');
      const second = createDraft('draft');
      store.set(draftKey('s1', 'l1'), first);
      store.set(draftKey('s1', 'l2'), second);
      expect(store.get(draftKey('s1', 'l1'))).toBe(first);
      expect(store.get(draftKey('s1', 'l2'))).toBe(second);
      expect(store.get(draftKey('s2', 'l1'))).toBeUndefined();
   });

   it('exports a module singleton', () => {
      expect(draftStore.get('none.none')).toBeUndefined();
   });
});
