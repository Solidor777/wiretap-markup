/**
 * Build the key of the draft of one level of one scene.
 * @param {string} sceneId - The id of the scene the draft belongs to.
 * @param {string} levelId - The id of the level the draft covers.
 * @returns {string} The key, `<sceneId>.<levelId>`.
 */
export function draftKey(sceneId, levelId) {
   return `${sceneId}.${levelId}`;
}

/**
 * Create a store that keeps one working draft per key.
 * @returns {{ get: (key: string) => (object | undefined), set: (key: string, draft: object) => void }} An object
 * with get and set over an in-memory map.
 */
export function createDraftStore() {
   /** @type {Map<string, object>} The drafts by key. */
   const drafts = new Map();
   return {
      get(key) {
         return drafts.get(key);
      },
      set(key, draft) {
         drafts.set(key, draft);
      },
   };
}

/** @type {ReturnType<typeof createDraftStore>} The store the tools share. */
export const draftStore = createDraftStore();
