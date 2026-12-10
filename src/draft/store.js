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
 * @returns {{ get: (key: string) => (object | undefined), set: (key: string, draft: object) => void,
 * forScene: (sceneId: string) => { levelId: string, draft: object }[] }} An object with get, set and forScene over
 * an in-memory map.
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
      forScene(sceneId) {
         /** @type {string} The key prefix of the scene's drafts. */
         const prefix = `${sceneId}.`;
         /** @type {{ levelId: string, draft: object }[]} The scene's drafts, in insertion order. */
         const found = [];
         for (const [key, draft] of drafts) {
            if (key.startsWith(prefix)) {
               found.push({
                  levelId: key.slice(prefix.length),
                  draft,
               });
            }
         }
         return found;
      },
   };
}

/** @type {ReturnType<typeof createDraftStore>} The store the tools share. */
export const draftStore = createDraftStore();
