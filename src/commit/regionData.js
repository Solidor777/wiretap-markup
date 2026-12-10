import { FLAG_SCOPE } from '~/constants.js';

/**
 * @type {Readonly<Record<string, string>>} The movement action each link kind changes level by: stairs are walked,
 * ladders climbed. The `changeLevel` behaviour reads its `movementActions` set
 * (`FV/client/data/region-behaviors/change-level.mjs:25-34`).
 */
export const LINK_ACTIONS = Object.freeze({
   stairs: 'walk',
   ladder: 'climb',
});

/** @type {Readonly<Record<string, string>>} The region name prefix of each link kind. */
const LINK_NAMES = Object.freeze({
   stairs: 'Stairs',
   ladder: 'Ladder',
});

/**
 * Turn the draft's level links into Foundry region data: one region per link, its one polygon shape the link's
 * outline (`FV/common/data/data.mjs:474-497`), its levels the link's levels and one `changeLevel` behaviour
 * (`FV/common/documents/region.mjs:48-90`). Foundry fills every other field. The flag names the home level, so only
 * a commit of that level's draft replaces the region.
 * @param {import('~/draft/model.js').Link[]} links - The draft's links.
 * @param {{ levelId: string }} options - The home level of the draft.
 * @returns {object[]} The region data, one per link, in draft order.
 */
export function linksToRegionData(links, { levelId }) {
   return links.map((link) => ({
      name: `${LINK_NAMES[link.kind]} ${link.id}`,
      shapes: [
         {
            type: 'polygon',
            points: link.points,
            hole: false,
         },
      ],
      levels: link.levels,
      behaviors: [
         {
            type: 'changeLevel',
            system: { movementActions: [LINK_ACTIONS[link.kind]] },
         },
      ],
      flags: {
         [FLAG_SCOPE]: {
            home: levelId,
            link: link.id,
         },
      },
   }));
}
