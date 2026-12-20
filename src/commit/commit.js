import { MarkupError } from '~/errors.js';
import { AUTO_SOURCE, FLAG_SCOPE } from '~/constants.js';
import { commitBlockers, runsToWallData } from '~/commit/wallData.js';
import { linksToRegionData } from '~/commit/regionData.js';
import { wallsOnLevel } from '~/view/walls.js';

/**
 * @typedef {object} CommitResult
 * @property {number} created - The walls created.
 * @property {number} deleted - The walls deleted.
 * @property {number} keptModule - This level's earlier map_commit walls that remain.
 * @property {number} keptOther - Hand-made walls set to this level alone that remain; walls on every level are not
 * counted.
 * @property {number} regionsCreated - The level-link regions created.
 * @property {number} regionsDeleted - This level's earlier regions deleted.
 * @property {number} keptRegions - This level's earlier regions that remain.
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
/** @type {string} What the agent reads after a delete failed; the counts beside it come from the scene. */
const DELETE_NOTE = 'A failed delete may already have removed some of the old walls and regions; the counts are read '
   + 'from the scene after the failure. Call map_commit again once the user allows it.';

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
 * Split the walls of a level by who owns them. `own` is every wall of the scene whose module flag names this level as
 * its home and has no source: the walls a commit of this level's draft wrote, on whatever levels they stand. The other
 * walls on the level that carry no module flag, or the auto walls flag (auto walls count as hand-made), split into the
 * hand-made walls set to this level alone and those that apply to every level (no level, or every level of the scene
 * listed); both count toward the ask, and only the first are deleted, with `removeOtherWalls`. A wall carrying the
 * module flag with another home, or with no home, belongs to no commit of this level and is left out. A hand-made wall
 * listing only some of the levels also applies to other levels, so it is neither counted nor deleted. A wall set to
 * one level is "this level alone" only when the scene has more than one level; on a one-level scene it lists every
 * level. A scene has at least one level.
 * @param {{ walls: Iterable<object>, levels: Iterable<{ id: string }> }} scene - The scene document.
 * @param {string} levelId - The level whose walls are listed.
 * @returns {{ own: object[], other: object[], everyLevel: object[] }} The walls this level's commits own, the
 * hand-made walls of this level alone, and the hand-made walls on every level.
 */
export function levelWalls(scene, levelId) {
   /** @type {string[]} The ids of every level of the scene. */
   const sceneLevelIds = [...scene.levels].map((level) => level.id);
   /** @type {object[]} The walls a commit of this level wrote. */
   const own = [...scene.walls].filter((wall) => {
      /** @type {object | undefined} The wall's module flag. */
      const flag = wall.flags[FLAG_SCOPE];
      return flag !== undefined && flag.source === undefined && flag.home === levelId;
   });
   /** @type {object[]} The hand-made walls. */
   const other = [];
   /** @type {object[]} The hand-made walls that apply to every level. */
   const everyLevel = [];
   for (const wall of wallsOnLevel(scene, levelId)) {
      if (wall.flags[FLAG_SCOPE] !== undefined && wall.flags[FLAG_SCOPE].source !== AUTO_SOURCE) {
         continue;
      }
      if (wall.levels.size === 0 || sceneLevelIds.every((id) => wall.levels.has(id))) {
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
 * List the regions a commit of this level wrote: those whose module flag names this level as their home. A region the
 * GM made carries no module flag, so it is never listed.
 * @param {{ regions: Iterable<object> }} scene - The scene document.
 * @param {string} levelId - The home level.
 * @returns {object[]} The level's own regions, in the scene's order.
 */
export function levelRegions(scene, levelId) {
   return [...scene.regions].filter((region) => region.flags[FLAG_SCOPE]?.home === levelId);
}

/**
 * Count the documents of a list that are still on the scene.
 * @param {{ id: string }[]} documents - The documents listed before the delete.
 * @param {Set<string>} presentIds - The ids of the scene's walls and regions after the delete.
 * @returns {number} The number of documents whose id is in presentIds.
 */
function countRemaining(documents, presentIds) {
   return documents.filter((document) => presentIds.has(document.id)).length;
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
 * Name up to the first ten ids of a list.
 * @param {string[]} ids - The run, link or opening ids a refusal names.
 * @returns {string} The first ten ids joined by commas.
 */
function namedIds(ids) {
   return ids.slice(0, IDS_NAMED_MAX).join(', ');
}

/**
 * Refuse a commit the draft cannot make.
 * @param {import('~/draft/model.js').Draft | undefined} draft - The level's draft.
 * @param {string} windowStyle - The Default window style setting.
 * @param {string[]} sceneLevelIds - The ids of every level of the scene.
 * @returns {void}
 * @throws {MarkupError} DRAFT_EMPTY, OPENING_UNCLASSIFIED, WINDOW_STYLE_NEEDED, LEVELS_INVALID or
 * LINK_LEVELS_INVALID.
 */
function checkDraft(draft, windowStyle, sceneLevelIds) {
   if (!draft || (draft.runs.length === 0 && draft.links.length === 0)) {
      throw new MarkupError('DRAFT_EMPTY', 'There is no draft to commit.');
   }
   /** @type {{ unknown: string[], unstyled: string[] }} The blocking openings. */
   const blockers = commitBlockers(draft.runs, windowStyle);
   if (blockers.unknown.length > 0) {
      throw new MarkupError('OPENING_UNCLASSIFIED', `Classify these openings first: ${namedIds(blockers.unknown)}.`);
   }
   if (blockers.unstyled.length > 0) {
      throw new MarkupError(
         'WINDOW_STYLE_NEEDED',
         `Default window style is mixed: set style on each window: ${namedIds(blockers.unstyled)}.`,
      );
   }
   /**
    * Tell whether a list names a level the scene does not have.
    * @param {string[]} levels - The level ids.
    * @returns {boolean} True when one id is not a level of the scene.
    */
   const namesMissing = (levels) => levels.some((id) => !sceneLevelIds.includes(id));
   /** @type {string[]} The runs whose level list names a level the scene lacks. */
   const badRuns = draft.runs
      .filter((run) => Array.isArray(run.levels) && namesMissing(run.levels))
      .map((run) => run.id);
   if (badRuns.length > 0) {
      throw new MarkupError(
         'LEVELS_INVALID',
         `These runs name a level the scene does not have: ${namedIds(badRuns)}.`,
      );
   }
   /** @type {string[]} The links with fewer than two levels or a level the scene lacks. */
   const badLinks = draft.links
      .filter((link) => link.levels.length < 2 || namesMissing(link.levels))
      .map((link) => link.id);
   if (badLinks.length > 0) {
      throw new MarkupError(
         'LINK_LEVELS_INVALID',
         `These links need two or more levels of the scene: ${namedIds(badLinks)}.`,
      );
   }
}

/**
 * Create documents of one class in chunks.
 * @param {object} scene - The scene document.
 * @param {'Wall' | 'Region'} documentName - The embedded document class.
 * @param {object[]} data - The document data.
 * @param {{ createDocuments: Function }} core - Wiretap's core write API.
 * @param {(done: number) => void} onChunk - Called with the count created after each finished chunk.
 * @param {(done: number, message: string) => string} failure - Words the COMMIT_FAILED text from the count created
 * and the cut error message.
 * @returns {Promise<void>} Resolves when every document exists.
 * @throws {MarkupError} COMMIT_FAILED in the words of `failure`.
 */
async function createChunks(scene, documentName, data, core, onChunk, failure) {
   /** @type {number} The documents created so far. */
   let done = 0;
   for (const chunk of chunksOf(data, COMMIT_CHUNK)) {
      try {
         await core.createDocuments({
            documentName,
            parentUuid: scene.uuid,
            data: chunk,
         });
      } catch (error) {
         throw new MarkupError('COMMIT_FAILED', failure(done, cutUtf8(String(error?.message), FAILURE_TEXT_MAX)));
      }
      done += chunk.length;
      onChunk(done);
   }
}

/**
 * Word the default delete reason from the counts.
 * @param {import('~/scene/target.js').MapTarget} target - The resolved scene and level.
 * @param {number} walls - This level's earlier walls being replaced.
 * @param {number} regions - This level's earlier regions being replaced.
 * @param {number | null} others - The hand-made walls removed, or null without `removeOtherWalls`.
 * @returns {string} The reason the GM sees.
 */
function defaultReason(target, walls, regions, others) {
   /** @type {string} What is replaced. */
   const replaced = regions > 0 ? `${walls} walls and ${regions} level links` : `${walls} walls`;
   /** @type {string} The removal of hand-made walls, when asked. */
   const removed = others === null ? '' : ` and remove ${others} other walls`;
   return `Replace ${replaced} map_commit wrote earlier${removed} on ${target.scene.name}, `
      + `level ${target.level.name}.`;
}

/**
 * Commit a draft to the scene: create the new walls, then the new regions of the level links, then delete this
 * level's earlier walls and regions (and the hand-made walls of this level alone with `removeOtherWalls`) in one
 * delete list. A shared run is written once, with its levels; a wall or region whose home is another level, a
 * hand-made region and a hand-made wall on several or every level are never deleted.
 * @param {object} options - The commit inputs.
 * @param {import('~/scene/target.js').MapTarget} options.target - The resolved scene and level.
 * @param {import('~/draft/model.js').Draft | undefined} options.draft - The level's draft.
 * @param {{ createDocuments: Function, deleteDocuments: Function }} options.core - Wiretap's core write API; one
 * delete call may mix walls and regions.
 * @param {string} options.windowStyle - The Default window style setting.
 * @param {boolean} [options.userAsked] - Whether the user agreed to a commit over many hand-made walls.
 * @param {boolean} [options.removeOtherWalls] - Whether the hand-made walls of the level are deleted too.
 * @param {string} [options.reason] - The reason shown to the GM when the deletes are approved.
 * @returns {Promise<CommitResult>} What was created, deleted and kept.
 * @throws {MarkupError} DRAFT_EMPTY, OPENING_UNCLASSIFIED, WINDOW_STYLE_NEEDED, LEVELS_INVALID, LINK_LEVELS_INVALID,
 * OTHER_WALLS_ASK or COMMIT_FAILED.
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
   checkDraft(draft, windowStyle, [...target.scene.levels].map((level) => level.id));
   /** @type {{ own: object[], other: object[], everyLevel: object[] }} The level's walls before anything is written. */
   const { own, other, everyLevel } = levelWalls(target.scene, target.levelId);
   /** @type {object[]} The level's earlier regions before anything is written. */
   const ownRegions = levelRegions(target.scene, target.levelId);
   /** @type {number} The hand-made walls counted toward the ask. */
   const handMade = other.length + everyLevel.length;
   if (handMade > OTHER_WALLS_ASK_LIMIT && !userAsked) {
      throw new MarkupError(
         'OTHER_WALLS_ASK',
         `The level has ${handMade} walls map_commit did not write, counting walls that apply to every level `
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
      home: target.levelId,
   });
   /** @type {object[]} The regions to create. */
   const regionData = linksToRegionData(draft.links, { levelId: target.levelId });
   /** @type {string[]} One line per finished chunk. */
   const progress = [];
   await createChunks(
      target.scene,
      'Wall',
      data,
      core,
      (done) => progress.push(`create ${done}/${data.length}`),
      (done, message) => `${done} of ${data.length} walls created, then: ${message}`,
   );
   await createChunks(
      target.scene,
      'Region',
      regionData,
      core,
      (done) => progress.push(`create regions ${done}/${regionData.length}`),
      (done, message) => `${data.length} walls and ${done} of ${regionData.length} regions created, then: ${message}`,
   );
   /** @type {object[]} The walls to delete: this level's own, then the hand-made ones when asked. */
   const doomedWalls = removeOtherWalls ? own.concat(other) : own;
   /** @type {object[]} The one delete list: the walls, then this level's own regions. */
   const doomed = doomedWalls.concat(ownRegions);
   /** @type {string} The reason the GM sees. */
   const why = (
      reason ?? defaultReason(target, own.length, ownRegions.length, removeOtherWalls ? other.length : null)
   ).slice(0, REASON_MAX);
   /** @type {number} The documents of the finished delete chunks, for the progress lines. */
   let done = 0;
   /** @type {string | undefined} The refused delete's code and cut text, when a delete call failed. */
   let deleteError;
   try {
      for (const chunk of chunksOf(doomed, COMMIT_CHUNK)) {
         await core.deleteDocuments({
            uuids: chunk.map((document) => document.uuid),
            reason: why,
         });
         done += chunk.length;
         progress.push(`delete ${done}/${doomed.length}`);
      }
   } catch (error) {
      deleteError = (error?.code ? `${error.code}: ` : '') + cutUtf8(String(error?.message), FAILURE_TEXT_MAX);
   }
   // Foundry's client removes each deleted document from the scene's embedded collection before the delete call
   // resolves (FV/client/data/client-backend.mjs), so the scene after the loop, finished or failed, tells which of the
   // listed documents are gone, even when one failed call removed its walls and then threw on its regions.
   /** @type {Set<string>} The ids of the scene's walls and regions after the delete. */
   const presentIds = new Set([
      ...[...target.scene.walls].map((wall) => wall.id),
      ...[...target.scene.regions].map((region) => region.id),
   ]);
   /** @type {number} The commit's own walls still on the scene. */
   const ownRemaining = countRemaining(own, presentIds);
   /** @type {number} The hand-made walls of this level alone still on the scene. */
   const otherRemaining = countRemaining(other, presentIds);
   /** @type {number} The commit's own regions still on the scene. */
   const keptRegions = countRemaining(ownRegions, presentIds);
   /** @type {CommitResult} The counts and notes handed back to the agent. */
   const result = {
      created: data.length,
      deleted: own.length - ownRemaining + (removeOtherWalls ? other.length - otherRemaining : 0),
      keptModule: ownRemaining,
      // Without removeOtherWalls the hand-made walls are not the commit's to report: one the GM removed meanwhile
      // counts.
      keptOther: removeOtherWalls ? otherRemaining : other.length,
      regionsCreated: regionData.length,
      regionsDeleted: ownRegions.length - keptRegions,
      keptRegions,
      progress,
   };
   if (deleteError !== undefined) {
      result.deleteError = deleteError;
      result.note = DELETE_NOTE;
   }
   return result;
}
