/** @type {Readonly<Record<string, string>>} The draft overlay colour of each run, opening and link kind. */
export const KIND_COLORS = Object.freeze({
   wall: '#ff3030',
   fence: '#ffd000',
   curtain: '#00c8ff',
   door: '#30d030',
   secret: '#b040ff',
   window: '#3070ff',
   gap: '#c0c0c0',
   unknown: '#ff40ff',
   link: '#ff8c00',
});

/**
 * List the walls that apply to a level: those with no level set and those that hold the level.
 * @param {{ walls: Iterable<{ levels: Set<string> }> }} scene - The scene document.
 * @param {string} levelId - The id of the level the walls must apply to.
 * @returns {object[]} The walls, in the scene's order.
 */
export function wallsOnLevel(scene, levelId) {
   return [...scene.walls].filter((wall) => wall.levels.size === 0 || wall.levels.has(levelId));
}
