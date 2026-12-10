import { describe, it, expect } from 'vitest';
import { createDraftStore, draftKey, draftStore } from '~/draft/store.js';
import { createDraft } from '~/draft/model.js';

describe('draft store', () => {
   it('builds the key from the scene and level ids', () => {
      expect(draftKey('scene1', 'level1')).toBe('scene1.level1');
   });

   it('drafts of two scene and level keys stay apart', () => {
      const store = createDraftStore();
      const first = createDraft();
      const second = createDraft();
      store.set(draftKey('s1', 'l1'), first);
      store.set(draftKey('s1', 'l2'), second);
      expect(store.get(draftKey('s1', 'l1'))).toBe(first);
      expect(store.get(draftKey('s1', 'l2'))).toBe(second);
      expect(store.get(draftKey('s2', 'l1'))).toBeUndefined();
   });

   it('forScene lists the drafts of one scene with their level ids, in the order they were stored', () => {
      const store = createDraftStore();
      const a = createDraft();
      const b = createDraft();
      const c = createDraft();
      store.set(draftKey('S1', 'L1'), a);
      store.set(draftKey('S2', 'L1'), c);
      store.set(draftKey('S1', 'L2'), b);
      expect(store.forScene('S1')).toEqual([
         {
            levelId: 'L1',
            draft: a,
         },
         {
            levelId: 'L2',
            draft: b,
         },
      ]);
      expect(store.forScene('S1')[0].draft).toBe(a);
      expect(store.forScene('S1')[1].draft).toBe(b);
      expect(store.forScene('S3')).toEqual([]);
   });

   it('exports a module singleton', () => {
      expect(draftStore.get('none.none')).toBeUndefined();
   });
});
