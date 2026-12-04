/** @type {Readonly<Record<string, string>>} The overlay colour of each run, opening and wall kind. */
export const KIND_COLORS = Object.freeze({
   wall: '#ff3030',
   fence: '#ffd000',
   curtain: '#00c8ff',
   door: '#30d030',
   secret: '#b040ff',
   window: '#3070ff',
   gap: '#c0c0c0',
   unknown: '#ff40ff',
});

/**
 * Name the kind of a Foundry wall from its restriction and door values. A clear window is the same Foundry wall as a
 * fence, so it reads as a fence.
 * @param {{ move: number, sight: number, light: number, door: number }} wall - The wall's flattened values.
 * @returns {'wall' | 'fence' | 'curtain' | 'door' | 'secret' | 'window'} The kind name the overlay colours by.
 */
export function wallKind(wall) {
   if (wall.door === 1) {
      return 'door';
   }
   if (wall.door === 2) {
      return 'secret';
   }
   if (wall.sight === 30) {
      return 'window';
   }
   if (wall.move === 20 && wall.sight === 20) {
      return 'wall';
   }
   if (wall.move === 20 && wall.sight === 0 && wall.light === 0) {
      return 'fence';
   }
   if (wall.move === 0) {
      return 'curtain';
   }
   return 'wall';
}

/**
 * List the walls that apply to a level: those with no level set and those that hold the level.
 * @param {{ walls: Iterable<{ levels: Set<string> }> }} scene - The scene document.
 * @param {string} levelId - The id of the level the walls must apply to.
 * @returns {object[]} The walls, in the scene's order.
 */
export function wallsOnLevel(scene, levelId) {
   return [...scene.walls].filter((wall) => wall.levels.size === 0 || wall.levels.has(levelId));
}
