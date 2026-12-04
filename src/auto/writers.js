/**
 * @typedef {object} WallWriter
 * @property {(data: object[]) => Promise<unknown>} create - Creates the walls from their data.
 * @property {(walls: object[]) => Promise<unknown>} remove - Deletes the wall documents.
 */

/**
 * Write walls through Foundry directly, for the Walls-controls button and the macro.
 * @param {{ createEmbeddedDocuments: Function, deleteEmbeddedDocuments: Function }} scene - The scene document.
 * @returns {WallWriter} A writer that creates and deletes embedded walls of the scene.
 */
export function foundryWriter(scene) {
   return {
      create: (data) => scene.createEmbeddedDocuments('Wall', data),
      remove: (walls) => scene.deleteEmbeddedDocuments('Wall', walls.map((wall) => wall.id)),
   };
}

/**
 * Write walls through Wiretap's core write API, for the agent tool, so Wiretap's permission checks apply.
 * @param {{ createDocuments: Function, deleteDocuments: Function }} core - Wiretap's core write API.
 * @param {{ uuid: string }} scene - The scene document.
 * @param {string} reason - The reason shown to the GM when the delete is approved.
 * @returns {WallWriter} A writer that creates and deletes the scene's walls through the core.
 */
export function coreWriter(core, scene, reason) {
   return {
      create: (data) => core.createDocuments({
         documentName: 'Wall',
         parentUuid: scene.uuid,
         data,
      }),
      remove: (walls) => core.deleteDocuments({
         uuids: walls.map((wall) => wall.uuid),
         reason,
      }),
   };
}
