import { MarkupError } from '~/errors.js';
import { AUTO_SOURCE, FLAG_SCOPE } from '~/constants.js';
import { commitBlockers, runsToWallData } from '~/commit/wallData.js';
import { wallsOnLevel } from '~/view/walls.js';

/**
 * @typedef {object} CommitResult
 * @property {number} created - The walls created.
 * @property {number} deleted - The walls deleted.
 * @property {number} keptModule - This module's earlier walls that remain.
 * @property {number} keptOther - Hand-made walls set to this level alone that remain; walls on every level are not
 * counted.
 * @property {string[]} progress - One line per finished chunk.
 * @property {string} [deleteError] - The code and the bounded message of the refused or failed delete.
 * @property {string} [note] - What the agent does next after a failed delete.
 */

/** @type {number} The most documents one create or delete call carries. */
export const COMMIT_CHUNK = 500;
/** @type {number} The most hand-made walls a commit leaves unasked about. */
export const OTHER_WALLS_ASK_LIMIT = 20;
/** @type {number} The most ids a refusal names. */
const IDS_NAMED_MAX = 10;
/** @type {number} The most UTF-8 bytes of a failure message the result repeats; Wiretap cuts an error text at 256. */
export const FAILURE_TEXT_MAX = 160;
/** @type {TextEncoder} Counts the UTF-8 bytes of a character. */
const ENCODER = new TextEncoder();
/** @type {number} The most characters of a delete reason. */
export const REASON_MAX = 500;
/** @type {string} What the agent does after a delete was refused. */
const DELETE_NOTE = 'The scene keeps the old and the new walls until the old ones are deleted. '
   + 'Call map_commit again once the user allows it.';

/**
 * Cut a text to a UTF-8 byte limit without splitting a character.
 * @param {string} text - The text to cut.
 * @param {number} maxBytes - The most UTF-8 bytes the result holds.
 * @returns {string} The longest prefix of whole characters within the limit.
 */
export function cutUtf8(text, maxBytes) {
   /** @type {number} The bytes kept so far. */
   let bytes = 0;
   /** @type {string} The characters kept so far. */
   let kept = '';
   for (const character of text) {
      bytes += ENCODER.encode(character).length;
      if (bytes > maxBytes) {
         break;
      }
      kept += character;
   }
   return kept;
}

/**
 * Split the walls of a level into those this module made, the hand-made walls set to this level alone and the hand-made
 * walls that apply to every level (no level, or every level of the scene listed). Those count toward the ask but are
 * never deleted. A wall that auto walls placed (flag source `auto`) is hand-made too. A hand-made wall listing only
 * some of the levels also applies to other levels, so it is neither counted nor deleted. A wall set to one level is
 * "this level alone" only when the scene has more than one level; on
 * a one-level scene it lists every level. A scene has at least one level.
 * @param {{ walls: Iterable<object> }} scene - The scene document.
 * @param {string} levelId - The level whose walls are listed.
 * @returns {{ own: object[], other: object[], everyLevel: object[] }} The walls carrying this module's flag with
 * no auto source, the hand-made walls of this level alone, and the hand-made walls on every level.
 */
export function levelWalls(scene, levelId) {
   /** @type {string[]} The ids of every level of the scene. */
   const sceneLevelIds = [...scene.levels].map((level) => level.id);
   /** @type {object[]} The walls of this module. */
   const own = [];
   /** @type {object[]} The hand-made walls. */
   const other = [];
   /** @type {object[]} The hand-made walls that apply to every level. */
   const everyLevel = [];
   for (const wall of wallsOnLevel(scene, levelId)) {
      if (wall.flags?.[FLAG_SCOPE] && wall.flags[FLAG_SCOPE].source !== AUTO_SOURCE) {
         own.push(wall);
      } else if (wall.levels.size === 0 || sceneLevelIds.every((id) => wall.levels.has(id))) {
         everyLevel.push(wall);
      } else if (wall.levels.size === 1) {
         other.push(wall);
      }
   }
   return {
      own,
      other,
      everyLevel,
   };
}

/**
 * Cut a list into chunks.
 * @param {object[]} items - The list.
 * @param {number} size - The chunk size.
 * @returns {object[][]} The chunks, in order.
 */
export function chunksOf(items, size) {
   /** @type {object[][]} The consecutive slices of the list. */
   const chunks = [];
   for (let i = 0; i < items.length; i += size) {
      chunks.push(items.slice(i, i + size));
   }
   return chunks;
}

/**
 * Refuse a commit the draft cannot make.
 * @param {import('~/draft/model.js').Draft | undefined} draft - The level's draft.
 * @param {string} windowStyle - The Default window style setting.
 * @returns {void}
 * @throws {MarkupError} DRAFT_EMPTY, OPENING_UNCLASSIFIED or WINDOW_STYLE_NEEDED.
 */
function checkDraft(draft, windowStyle) {
   if (!draft || draft.runs.length === 0) {
      throw new MarkupError('DRAFT_EMPTY', 'There is no draft to commit.');
   }
   /** @type {{ unknown: string[], unstyled: string[] }} The blocking openings. */
   const blockers = commitBlockers(draft.runs, windowStyle);
   if (blockers.unknown.length > 0) {
      throw new MarkupError(
         'OPENING_UNCLASSIFIED',
         `Classify these openings first: ${blockers.unknown.slice(0, IDS_NAMED_MAX).join(', ')}.`,
      );
   }
   if (blockers.unstyled.length > 0) {
      throw new MarkupError(
         'WINDOW_STYLE_NEEDED',
         `Default window style is mixed: set style on each window: `
            + `${blockers.unstyled.slice(0, IDS_NAMED_MAX).join(', ')}.`,
      );
   }
}

/**
 * Create the walls in chunks.
 * @param {object} scene - The scene document.
 * @param {object[]} data - The wall data.
 * @param {{ createDocuments: Function }} core - Wiretap's core write API.
 * @param {string[]} progress - The progress lines; each finished chunk adds one.
 * @returns {Promise<void>} Resolves when every wall exists.
 * @throws {MarkupError} COMMIT_FAILED naming how many walls exist.
 */
async function createWalls(scene, data, core, progress) {
   /** @type {number} The walls created so far. */
   let done = 0;
   for (const chunk of chunksOf(data, COMMIT_CHUNK)) {
      try {
         await core.createDocuments({
            documentName: 'Wall',
            parentUuid: scene.uuid,
            data: chunk,
         });
      } catch (error) {
         throw new MarkupError(
            'COMMIT_FAILED',
            `${done} of ${data.length} walls created, then: ${cutUtf8(String(error?.message), FAILURE_TEXT_MAX)}`,
         );
      }
      done += chunk.length;
      progress.push(`create ${done}/${data.length}`);
   }
}

/**
 * Commit a draft to the scene: create the new walls, then delete the old ones.
 * @param {object} options - The commit inputs.
 * @param {import('~/scene/target.js').MapTarget} options.target - The resolved scene and level.
 * @param {import('~/draft/model.js').Draft | undefined} options.draft - The level's draft.
 * @param {{ createDocuments: Function, deleteDocuments: Function }} options.core - Wiretap's core write API.
 * @param {string} options.windowStyle - The Default window style setting.
 * @param {boolean} [options.userAsked] - Whether the user agreed to a commit over many hand-made walls.
 * @param {boolean} [options.removeOtherWalls] - Whether the hand-made walls of the level are deleted too.
 * @param {string} [options.reason] - The reason shown to the GM when the deletes are approved.
 * @returns {Promise<CommitResult>} What was created, deleted and kept.
 * @throws {MarkupError} DRAFT_EMPTY, OPENING_UNCLASSIFIED, WINDOW_STYLE_NEEDED, OTHER_WALLS_ASK or COMMIT_FAILED.
 */
export async function commitDraft({
   target,
   draft,
   core,
   windowStyle,
   userAsked = false,
   removeOtherWalls = false,
   reason,
}) {
   checkDraft(draft, windowStyle);
   /** @type {{ own: object[], other: object[], everyLevel: object[] }} The level's walls before anything is written. */
   const { own, other, everyLevel } = levelWalls(target.scene, target.levelId);
   /** @type {number} The hand-made walls counted toward the ask. */
   const handMade = other.length + everyLevel.length;
   if (handMade > OTHER_WALLS_ASK_LIMIT && !userAsked) {
      throw new MarkupError(
         'OTHER_WALLS_ASK',
         `The level has ${handMade} walls this module did not make, counting walls that apply to every level `
            + '(no level set, or all levels of the scene set) but not walls shared by only some levels; '
            + 'ask the user, then call again with userAsked: true.',
      );
   }
   /** @type {object[]} The walls to create. */
   const data = runsToWallData(draft.runs, {
      levelId: target.levelId,
      gridSize: target.gridSize,
      distance: target.distance,
      windowStyle,
   });
   /** @type {string[]} One line per finished chunk. */
   const progress = [];
   await createWalls(target.scene, data, core, progress);
   /** @type {object[]} The walls to delete: this module's, then the hand-made ones when asked. */
   const doomed = removeOtherWalls ? own.concat(other) : own;
   /** @type {string} The reason the GM sees. */
   const why = (
      reason ??
      (removeOtherWalls
         ? `Replace ${own.length} walls Wiretap Markup made earlier and remove ${other.length} other walls `
            + `on ${target.scene.name}, level ${target.level.name}.`
         : `Replace ${own.length} walls Wiretap Markup made earlier on ${target.scene.name}, `
            + `level ${target.level.name}.`)
   ).slice(0, REASON_MAX);
   /** @type {number} The walls deleted so far. */
   let deleted = 0;
   /** @type {CommitResult} The counts and notes handed back to the agent. */
   const result = {
      created: data.length,
      deleted: 0,
      keptModule: 0,
      keptOther: 0,
      progress,
   };
   try {
      for (const chunk of chunksOf(doomed, COMMIT_CHUNK)) {
         await core.deleteDocuments({
            uuids: chunk.map((wall) => wall.uuid),
            reason: why,
         });
         deleted += chunk.length;
         progress.push(`delete ${deleted}/${doomed.length}`);
      }
   } catch (error) {
      result.deleteError = (error?.code ? `${error.code}: ` : '') + cutUtf8(String(error?.message), FAILURE_TEXT_MAX);
      result.note = DELETE_NOTE;
   }
   result.deleted = deleted;
   result.keptModule = own.length - Math.min(deleted, own.length);
   result.keptOther = other.length - Math.max(0, deleted - own.length);
   return result;
}
