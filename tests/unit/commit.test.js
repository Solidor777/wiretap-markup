import { describe, it, expect } from 'vitest';
import { COMMIT_CHUNK, commitDraft, levelRegions, levelWalls } from '~/commit/commit.js';
import { mapCommitHandler } from '~/tools/mapCommit.js';

/**
 * Build a fake scene.
 * @param {object[]} walls - The wall documents the scene holds.
 * @param {string[]} [levelIds] - The ids of the scene's levels.
 * @param {object[]} [regions] - The region documents the scene holds.
 * @returns {object} A scene with a uuid, a name, its levels, the walls and the regions.
 */
function makeScene(walls, levelIds = [
   'L1',
   'L2',
   'L3',
], regions = []) {
   return {
      uuid: 'Scene.S1',
      name: 'Test Scene',
      levels: levelIds.map((id) => ({ id })),
      walls,
      regions,
   };
}

/**
 * Build a fake wall document.
 * @param {string} id - The wall id, also the end of its uuid.
 * @param {boolean} own - Whether map_commit made it.
 * @param {string[]} [levels] - The levels the wall holds.
 * @param {string} [home] - The home level the module flag names; the first of the levels by default.
 * @returns {object} A wall with a uuid, levels and flags.
 */
function makeWall(id, own, levels = ['L1'], home = levels[0]) {
   return {
      id,
      uuid: `Scene.S1.Wall.${id}`,
      levels: new Set(levels),
      flags: own
         ? { 'wiretap-markup': {
            home,
            run: 'r0',
         } }
         : {},
   };
}

/**
 * Build a fake wall document carrying the given module flag value.
 * @param {string} id - The wall id, also the end of its uuid.
 * @param {object} flag - The `wiretap-markup` flag value.
 * @param {string[]} levels - The levels the wall holds.
 * @returns {object} A wall with a uuid, levels and flags.
 */
function flaggedWall(id, flag, levels) {
   return {
      id,
      uuid: `Scene.S1.Wall.${id}`,
      levels: new Set(levels),
      flags: { 'wiretap-markup': flag },
   };
}

/**
 * Build a fake region document.
 * @param {string} id - The region id, also the end of its uuid.
 * @param {string | undefined} home - The home level its module flag names, or undefined for a region the GM made.
 * @param {string[]} [levels] - The levels the region holds.
 * @returns {object} A region with a uuid, levels and flags.
 */
function makeRegion(id, home, levels = [
   'L1',
   'L2',
]) {
   return {
      id,
      uuid: `Scene.S1.Region.${id}`,
      levels: new Set(levels),
      flags: home === undefined
         ? {}
         : { 'wiretap-markup': {
            home,
            link: 'k1',
         } },
   };
}

/**
 * Build a stairs link of the draft.
 * @param {string[]} [levels] - The levels the link joins.
 * @returns {object} A triangle stairs link with id k1.
 */
function makeLink(levels = [
   'L1',
   'L2',
]) {
   return {
      id: 'k1',
      points: [
         0,
         0,
         100,
         0,
         100,
         100,
      ],
      levels,
      kind: 'stairs',
   };
}

/**
 * Build a target over a scene.
 * @param {object} scene - The fake scene to resolve to.
 * @returns {object} A target for level L1 with 50 px spaces of 5 units.
 */
function makeTarget(scene) {
   return {
      scene,
      level: { name: 'Ground' },
      levelId: 'L1',
      gridSize: 50,
      distance: 5,
      key: 'S1.L1',
   };
}

/**
 * Build a draft of the given number of one-segment wall runs.
 * @param {number} count - The run count.
 * @returns {object} A draft whose runs are one-segment walls.
 */
function makeDraft(count) {
   /** @type {object[]} The wall runs of the draft. */
   const runs = [];
   for (let i = 0; i < count; i++) {
      runs.push({
         id: `r${i + 1}`,
         kind: 'wall',
         points: [
            0,
            i,
            100,
            i,
         ],
         openings: [],
      });
   }
   return {
      runs,
      links: [],
      nextRun: count + 1,
      nextOpening: 1,
      nextLink: 1,
   };
}

/**
 * Build a draft of one-segment wall runs and the given links.
 * @param {number} count - The run count.
 * @param {object[]} links - The stairs and ladders the draft holds.
 * @returns {object} A draft holding the runs and the links.
 */
function draftWithLinks(count, links) {
   return {
      ...makeDraft(count),
      links,
      nextLink: links.length + 1,
   };
}

/**
 * Build a recording core.
 * @param {{ failCreateAt?: number, failDelete?: boolean, createMessage?: string, deleteMessage?: string,
 * deleteCode?: string, removeFrom?: { walls: object[], regions: object[] } }} [fail] - What to refuse and with which
 * text; a successful delete splices the deleted documents out of `removeFrom`'s walls and regions before it resolves,
 * as Foundry's client does.
 * @returns {{ createDocuments: Function, deleteDocuments: Function, calls: object[] }} The core and its calls.
 */
function makeCore(fail = {}) {
   /** @type {object[]} The core calls recorded in order. */
   const calls = [];
   return {
      calls,
      async createDocuments(input) {
         if (fail.failCreateAt !== undefined && calls.filter((c) => c.type === 'create').length === fail.failCreateAt) {
            throw new Error(fail.createMessage ?? 'database refused');
         }
         calls.push({
            type: 'create',
            input,
         });
         return input.data.map((_, i) => ({ uuid: `new${i}` }));
      },
      async deleteDocuments(input) {
         if (fail.failDelete) {
            throw Object.assign(new Error(fail.deleteMessage ?? 'The GM denied the delete.'), {
               code: fail.deleteCode ?? 'APPROVAL_DENIED',
            });
         }
         calls.push({
            type: 'delete',
            input,
         });
         if (fail.removeFrom) {
            for (const list of [
               fail.removeFrom.walls,
               fail.removeFrom.regions,
            ]) {
               for (let i = list.length - 1; i >= 0; i--) {
                  if (input.uuids.includes(list[i].uuid)) {
                     list.splice(i, 1);
                  }
               }
            }
         }
         return [];
      },
   };
}

/**
 * Find the sentences of a note that say old documents are kept or remain without a word that leaves room for some of
 * them being gone ("some", "may", "might", "part", "any").
 * @param {string} note - The note the commit returned.
 * @returns {string[]} The sentences that claim every old document is still on the scene.
 */
function oldKeptClaims(note) {
   return note
      .split(/(?<=\.)\s+/)
      .filter((sentence) => /\bold\b/i.test(sentence) && /\b(keeps?|kept|remains?|stays?|still)\b/i.test(sentence))
      .filter((sentence) => !/\b(some|may|might|part|any)\b/i.test(sentence));
}

/**
 * Build a delete that records each call. The calls before `failAt` splice every document they name out of the scene
 * and resolve; the call at `failAt` splices only the walls it names and then rejects, as Wiretap's delete does when a
 * hook or the system cancels the regions of a call after its walls are gone.
 * @param {object} scene - The fake scene whose walls and regions the delete splices.
 * @param {object} core - The recording fake core whose calls the delete joins.
 * @param {number} [failAt] - The zero-based index of the delete call that stops, the first by default.
 * @returns {(input: { uuids: string[] }) => Promise<object[]>} The delete.
 */
function wallsThenFail(scene, core, failAt = 0) {
   return async (input) => {
      /** @type {boolean} Whether this call is the one that stops after its walls. */
      const stops = core.calls.filter((c) => c.type === 'delete').length === failAt;
      core.calls.push({
         type: 'delete',
         input,
      });
      /** @type {object[][]} The scene lists this call splices: the walls alone when it stops, else both. */
      const lists = stops
         ? [scene.walls]
         : [
            scene.walls,
            scene.regions,
         ];
      for (const list of lists) {
         /** @type {number} The index of the entry being checked, walked from the end so a splice skips nothing. */
         for (let i = list.length - 1; i >= 0; i--) {
            if (input.uuids.includes(list[i].uuid)) {
               list.splice(i, 1);
            }
         }
      }
      if (stops) {
         throw Object.assign(new Error('Some documents were deleted; a hook or the system cancelled the rest.'), {
            code: 'WRITE_NOT_APPLIED',
         });
      }
      return [];
   };
}

/**
 * Commit with the common arguments.
 * @param {object} scene - The fake scene to commit to.
 * @param {object} draft - The draft to commit.
 * @param {object} core - The recording fake core.
 * @param {object} [extra] - More commit options.
 * @returns {Promise<object>} The commit result.
 */
function commit(scene, draft, core, extra = {}) {
   return commitDraft({
      target: makeTarget(scene),
      draft,
      core,
      windowStyle: 'clear',
      ...extra,
   });
}

describe('levelWalls', () => {
   it('splits flagged walls from hand-made ones set to this level alone', () => {
      /** @type {object} A scene with own and hand walls, no-level and shared-level walls, and another level's wall. */
      const scene = makeScene([
         makeWall('a', true),
         makeWall('b', false),
         makeWall('c', false, []),
         makeWall('d', true, ['L2']),
         makeWall('e', false, [
            'L1',
            'L2',
         ]),
      ]);
      /** @type {{ own: object[], other: object[] }} The walls split by their flag. */
      const split = levelWalls(scene, 'L1');
      expect(split.own.map((w) => w.id)).toEqual(['a']);
      expect(split.other.map((w) => w.id)).toEqual(['b']);
      expect(split.everyLevel.map((w) => w.id)).toEqual(['c']);
      expect(split.other.map((w) => w.id)).not.toContain('e');
   });

   it('puts a wall listing every level of the scene among the every-level walls', () => {
      /** @type {object} A three-level scene with one wall listing all levels and one listing two. */
      const scene = makeScene([
         makeWall('all', false, [
            'L3',
            'L1',
            'L2',
         ]),
         makeWall('two', false, [
            'L1',
            'L2',
         ]),
      ]);
      /** @type {{ own: object[], other: object[], everyLevel: object[] }} The walls split by kind. */
      const split = levelWalls(scene, 'L1');
      expect(split.everyLevel.map((w) => w.id)).toEqual(['all']);
      expect(split.other).toEqual([]);
   });

   it('treats a wall set to the only level of a one-level scene as an every-level wall', () => {
      /** @type {{ own: object[], other: object[], everyLevel: object[] }} The walls split by kind. */
      const split = levelWalls(makeScene([makeWall('a', false)], ['L1']), 'L1');
      expect(split.everyLevel.map((w) => w.id)).toEqual(['a']);
      expect(split.other).toEqual([]);
   });
});

describe('levelWalls and levelRegions', () => {
   it('own walls are the walls whose flag home is the level, whatever their levels', () => {
      /** @type {object} A scene with three map_commit walls of home L1 and one of home L2 on L1 and L2. */
      const scene = makeScene([
         makeWall('one', true, ['L1']),
         makeWall('two', true, [
            'L1',
            'L2',
         ]),
         makeWall('all', true, [], 'L1'),
         makeWall('upper', true, [
            'L1',
            'L2',
         ], 'L2'),
      ]);
      expect(levelWalls(scene, 'L1').own.map((w) => w.id)).toEqual([
         'one',
         'two',
         'all',
      ]);
   });

   it('a tool wall with another home or no home is neither own nor counted as hand-made', () => {
      /** @type {object} A two-level scene with a shared wall of home L2 and a map_commit wall with no home. */
      const scene = makeScene([
         flaggedWall('upper', {
            home: 'L2',
            run: 'r0',
         }, [
            'L1',
            'L2',
         ]),
         flaggedWall('homeless', { run: 'r0' }, ['L1']),
      ], [
         'L1',
         'L2',
      ]);
      /** @type {{ own: object[], other: object[], everyLevel: object[] }} The walls split by kind. */
      const split = levelWalls(scene, 'L1');
      expect(split.own).toEqual([]);
      expect(split.other).toEqual([]);
      expect(split.everyLevel).toEqual([]);
   });

   it('own regions are the regions whose flag home is the level', () => {
      /** @type {object} A scene with a region of home L1, a hand-made region and a region of home L2. */
      const scene = makeScene([], undefined, [
         makeRegion('R1', 'L1'),
         makeRegion('hand', undefined),
         makeRegion('R2', 'L2'),
      ]);
      expect(levelRegions(scene, 'L1').map((r) => r.id)).toEqual(['R1']);
   });
});

describe('commitDraft', () => {
   it('creates in chunks of 500 and reports each chunk', async () => {
      /** @type {object} The recording fake core. */
      const core = makeCore();
      /** @type {object} The result the commit returned. */
      const result = await commit(makeScene([]), makeDraft(1200), core);
      expect(core.calls.map((c) => c.input.data.length)).toEqual([
         COMMIT_CHUNK,
         COMMIT_CHUNK,
         200,
      ]);
      expect(core.calls[0].input).toMatchObject({
         documentName: 'Wall',
         parentUuid: 'Scene.S1',
      });
      expect(result.progress).toEqual([
         'create 500/1200',
         'create 1000/1200',
         'create 1200/1200',
      ]);
      expect(result).toMatchObject({
         created: 1200,
         deleted: 0,
         keptModule: 0,
         keptOther: 0,
      });
   });

   it('deletes only the walls this module made on this level', async () => {
      /** @type {object} A scene with own, hand-made and other-level walls. */
      const scene = makeScene([
         makeWall('a', true),
         makeWall('b', false),
         makeWall('c', true, ['L2']),
      ]);
      /** @type {object} The recording fake core. */
      const core = makeCore({ removeFrom: scene });
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, makeDraft(1), core);
      /** @type {object} The delete call. */
      const del = core.calls.find((c) => c.type === 'delete');
      expect(del.input.uuids).toEqual(['Scene.S1.Wall.a']);
      expect(del.input.reason).toBe('Replace 1 walls map_commit wrote earlier on Test Scene, level Ground.');
      expect(result).toMatchObject({
         created: 1,
         deleted: 1,
         keptModule: 0,
         keptOther: 1,
      });
      expect(result.progress).toEqual([
         'create 1/1',
         'delete 1/1',
      ]);
   });

   it('uses the reason argument, cut to 500 characters', async () => {
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await commit(makeScene([makeWall('a', true)]), makeDraft(1), core, { reason: 'x'.repeat(600) });
      expect(core.calls.find((c) => c.type === 'delete').input.reason).toHaveLength(500);
   });

   it('more than 20 other walls refuses without userAsked and proceeds with it', async () => {
      /** @type {object[]} Twenty-one hand-made walls. */
      const walls = Array.from({ length: 21 }, (_, i) => makeWall(`h${i}`, false));
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await expect(commit(makeScene(walls), makeDraft(1), core)).rejects.toThrow(/^OTHER_WALLS_ASK/);
      expect(core.calls).toEqual([]);
      /** @type {object} The result the commit returned. */
      const result = await commit(makeScene(walls), makeDraft(1), core, { userAsked: true });
      expect(result).toMatchObject({
         created: 1,
         keptOther: 21,
      });
   });

   it('sorts an auto wall as hand-made: never its own, counted toward the ask', async () => {
      /** @type {object[]} Twenty-one walls auto walls placed, set to this level alone. */
      const walls = [];
      for (let i = 0; i < 21; i++) {
         walls.push({
            ...makeWall(`auto${i}`, false),
            flags: {
               'wiretap-markup': {
                  source: 'auto',
                  run: 'r1',
               },
            },
         });
      }
      /** @type {object} A two-level scene holding the auto walls. */
      const scene = makeScene(walls, [
         'L1',
         'L2',
      ]);
      /** @type {{ own: object[], other: object[] }} The walls split by their flag. */
      const split = levelWalls(scene, 'L1');
      expect(split.own).toEqual([]);
      expect(split.other).toHaveLength(21);
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await expect(commit(scene, makeDraft(1), core)).rejects.toThrow(/^OTHER_WALLS_ASK: The level has 21 /);
      await commit(scene, makeDraft(1), core, { userAsked: true });
      expect(core.calls.some((c) => c.type === 'delete')).toBe(false);
   });

   it('removeOtherWalls deletes the other walls of the level too', async () => {
      /** @type {object} A scene with one own and one hand-made wall. */
      const scene = makeScene([
         makeWall('a', true),
         makeWall('b', false),
      ]);
      /** @type {object} The recording fake core. */
      const core = makeCore({ removeFrom: scene });
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, makeDraft(1), core, { removeOtherWalls: true });
      expect(core.calls.find((c) => c.type === 'delete').input.uuids).toEqual([
         'Scene.S1.Wall.a',
         'Scene.S1.Wall.b',
      ]);
      expect(result).toMatchObject({
         deleted: 2,
         keptModule: 0,
         keptOther: 0,
      });
   });

   it('a denied delete keeps both sets and returns a note', async () => {
      /** @type {object} The result the commit returned. */
      const result = await commit(
         makeScene([
            makeWall('a', true),
            makeWall('b', true),
         ]),
         makeDraft(1),
         makeCore({ failDelete: true }),
      );
      expect(result).toMatchObject({
         created: 1,
         deleted: 0,
         keptModule: 2,
         deleteError: 'APPROVAL_DENIED: The GM denied the delete.',
      });
      expect(result.note).toEqual(expect.any(String));
   });

   it('a second commit after a denied delete removes both earlier sets and keeps its own', async () => {
      /** @type {object} The scene after a first commit whose delete was denied: old and new own walls. */
      const scene = makeScene([
         makeWall('old', true),
         makeWall('first', true),
      ]);
      /** @type {object} The recording fake core. */
      const core = makeCore({ removeFrom: scene });
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, makeDraft(1), core);
      expect(core.calls.find((c) => c.type === 'delete').input.uuids).toEqual([
         'Scene.S1.Wall.old',
         'Scene.S1.Wall.first',
      ]);
      expect(result).toMatchObject({
         created: 1,
         deleted: 2,
         keptModule: 0,
      });
   });

   it('a create failure names how far it got', async () => {
      /** @type {object} The core, refusing the second chunk. */
      const core = makeCore({ failCreateAt: 1 });
      await expect(commit(makeScene([makeWall('a', true)]), makeDraft(1200), core)).rejects.toThrow(
         /^COMMIT_FAILED: 500 of 1200 walls created, then: database refused/,
      );
      expect(core.calls.some((c) => c.type === 'delete')).toBe(false);
   });

   it('walls with no level count toward the ask and several levels do not', async () => {
      /** @type {object[]} Twenty no-level walls and twenty-one walls shared by two levels. */
      const walls = [
         ...Array.from({ length: 20 }, (_, i) => makeWall(`n${i}`, false, [])),
         ...Array.from({ length: 21 }, (_, i) => makeWall(`s${i}`, false, ['L1', 'L2'])),
         makeWall('mine', false),
      ];
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await expect(commit(makeScene(walls), makeDraft(1), core)).rejects.toThrow(
         /^OTHER_WALLS_ASK: The level has 21 walls map_commit did not write, counting walls that apply to every level/,
      );
      expect(core.calls).toEqual([]);
   });

   it('walls listing every level of the scene count toward the ask and are never deleted', async () => {
      /** @type {object[]} Twenty-one walls listing all three levels and one hand-made wall. */
      const walls = [
         ...Array.from({ length: 21 }, (_, i) => makeWall(`a${i}`, false, [
            'L1',
            'L2',
            'L3',
         ])),
         makeWall('mine', false),
      ];
      await expect(commit(makeScene(walls), makeDraft(1), makeCore())).rejects.toThrow(
         /^OTHER_WALLS_ASK: The level has 22 /,
      );
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await commit(makeScene(walls), makeDraft(1), core, {
         removeOtherWalls: true,
         userAsked: true,
      });
      expect(core.calls.find((c) => c.type === 'delete').input.uuids).toEqual(['Scene.S1.Wall.mine']);
   });

   it('on a one-level scene a wall set to that level counts toward the ask and is never deleted', async () => {
      /** @type {object[]} Twenty-one walls set to the only level and one this module made. */
      const walls = [
         ...Array.from({ length: 21 }, (_, i) => makeWall(`a${i}`, false)),
         makeWall('mine', true),
      ];
      /** @type {object} A one-level scene. */
      const scene = makeScene(walls, ['L1']);
      await expect(commit(scene, makeDraft(1), makeCore())).rejects.toThrow(/^OTHER_WALLS_ASK: The level has 21 /);
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await commit(scene, makeDraft(1), core, {
         removeOtherWalls: true,
         userAsked: true,
      });
      expect(core.calls.find((c) => c.type === 'delete').input.uuids).toEqual(['Scene.S1.Wall.mine']);
   });

   it('on a two-level scene a wall listing both levels counts toward the ask and is never deleted', async () => {
      /** @type {object[]} Twenty-one walls listing both levels and one hand-made wall for this level alone. */
      const walls = [
         ...Array.from({ length: 21 }, (_, i) => makeWall(`a${i}`, false, [
            'L1',
            'L2',
         ])),
         makeWall('mine', false),
      ];
      /** @type {object} A two-level scene. */
      const scene = makeScene(walls, [
         'L1',
         'L2',
      ]);
      await expect(commit(scene, makeDraft(1), makeCore())).rejects.toThrow(/^OTHER_WALLS_ASK: The level has 22 /);
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await commit(scene, makeDraft(1), core, {
         removeOtherWalls: true,
         userAsked: true,
      });
      expect(core.calls.find((c) => c.type === 'delete').input.uuids).toEqual(['Scene.S1.Wall.mine']);
   });

   it('walls with no level or several levels are never deleted', async () => {
      /** @type {object[]} Twenty-one walls with no level, one shared with another level, and one hand-made wall. */
      const walls = [
         ...Array.from({ length: 21 }, (_, i) => makeWall(`n${i}`, false, [])),
         makeWall('shared', false, [
            'L1',
            'L2',
         ]),
         makeWall('mine', false),
      ];
      /** @type {object} The scene holding the walls. */
      const scene = makeScene(walls);
      /** @type {object} The recording fake core. */
      const core = makeCore({ removeFrom: scene });
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, makeDraft(1), core, {
         removeOtherWalls: true,
         userAsked: true,
      });
      expect(core.calls.find((c) => c.type === 'delete').input.uuids).toEqual(['Scene.S1.Wall.mine']);
      expect(core.calls.find((c) => c.type === 'delete').input.reason).toBe(
         'Replace 0 walls map_commit wrote earlier and remove 1 other walls on Test Scene, level Ground.',
      );
      expect(result).toMatchObject({
         deleted: 1,
         keptOther: 0,
      });
   });

   it('a refused delete reaches the agent with its code and a bounded text', async () => {
      /** @type {object} The result of a commit whose delete failed with a long text of multi-byte characters. */
      const result = await commit(
         makeScene([makeWall('a', true)]),
         makeDraft(1),
         makeCore({
            failDelete: true,
            deleteCode: 'GATE_DENIED',
            deleteMessage: '界'.repeat(200),
         }),
      );
      expect(result.deleteError.startsWith('GATE_DENIED: 界')).toBe(true);
      /** @type {string} The message after the code. */
      const text = result.deleteError.slice('GATE_DENIED: '.length);
      expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(160);
   });

   it('a create failure text is cut by UTF-8 bytes so Wiretap keeps all of it', async () => {
      /** @type {Error | undefined} The refusal of a commit whose create failed with multi-byte text. */
      let refusal;
      try {
         await commit(
            makeScene([]),
            makeDraft(1200),
            makeCore({
               failCreateAt: 1,
               createMessage: '界'.repeat(200),
            }),
         );
      } catch (error) {
         refusal = error;
      }
      expect(refusal.message).toMatch(/^COMMIT_FAILED: 500 of 1200 walls created, then: 界/);
      expect(new TextEncoder().encode(refusal.message).length).toBeLessThanOrEqual(256);
   });

   it('an unknown opening blocks the commit before anything is written', async () => {
      /** @type {object} A draft with an unknown opening. */
      const draft = makeDraft(1);
      draft.runs[0].openings.push({
         id: 'o1',
         from: 10,
         to: 20,
         kind: 'unknown',
      });
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await expect(commit(makeScene([]), draft, core)).rejects.toThrow(/^OPENING_UNCLASSIFIED: .*o1/);
      expect(core.calls).toEqual([]);
   });

   it('an unstyled window under mixed blocks the commit', async () => {
      /** @type {object} A draft with an unstyled window. */
      const draft = makeDraft(1);
      draft.runs[0].openings.push({
         id: 'o1',
         from: 10,
         to: 20,
         kind: 'window',
      });
      await expect(commit(makeScene([]), draft, makeCore(), { windowStyle: 'mixed' })).rejects.toThrow(
         /^WINDOW_STYLE_NEEDED: .*o1/,
      );
   });

   it('no draft or no runs is DRAFT_EMPTY', async () => {
      await expect(commit(makeScene([]), undefined, makeCore())).rejects.toThrow(/^DRAFT_EMPTY/);
      await expect(commit(makeScene([]), makeDraft(0), makeCore())).rejects.toThrow(/^DRAFT_EMPTY/);
   });
});

describe('commitDraft with level links and shared walls', () => {
   it('creates walls, then one region per link, then deletes own walls and own regions in one delete list',
      async () => {
      /** @type {object} A scene holding one own wall and one own region of home L1. */
      const scene = makeScene([makeWall('a', true)], undefined, [makeRegion('R1', 'L1')]);
      /** @type {object} The recording fake core. */
      const core = makeCore({ removeFrom: scene });
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, draftWithLinks(1, [makeLink()]), core);
      expect(core.calls.map((c) => c.type)).toEqual([
         'create',
         'create',
         'delete',
      ]);
      expect(core.calls[0].input).toMatchObject({
         documentName: 'Wall',
         parentUuid: 'Scene.S1',
      });
      expect(core.calls[1].input).toMatchObject({
         documentName: 'Region',
         parentUuid: 'Scene.S1',
      });
      expect(core.calls[1].input.data).toHaveLength(1);
      expect(core.calls[2].input.uuids).toEqual([
         'Scene.S1.Wall.a',
         'Scene.S1.Region.R1',
      ]);
      expect(core.calls[2].input.reason)
         .toBe('Replace 1 walls and 1 level links map_commit wrote earlier on Test Scene, level Ground.');
      expect(result).toMatchObject({
         created: 1,
         deleted: 1,
         regionsCreated: 1,
         regionsDeleted: 1,
         keptModule: 0,
         keptRegions: 0,
      });
      expect(result.progress).toEqual([
         'create 1/1',
         'create regions 1/1',
         'delete 2/2',
      ]);
   });

   it('a commit of another level leaves a shared wall and the regions of another home alone and uncounted',
      async () => {
      /** @type {object[]} Twenty-one walls the upper level committed for both levels. */
      const walls = Array.from({ length: 21 }, (_, i) => makeWall(`u${i}`, true, [
         'L1',
         'L2',
      ], 'L2'));
      /** @type {object} A two-level scene: the shared walls list every level, and one region of home L2. */
      const scene = makeScene(walls, [
         'L1',
         'L2',
      ], [makeRegion('R2', 'L2')]);
      /** @type {object} The recording fake core. */
      const core = makeCore();
      /** @type {object} The result the commit of level L1 returned. */
      const result = await commit(scene, makeDraft(1), core);
      expect(core.calls.some((c) => c.type === 'delete')).toBe(false);
      expect(result).toMatchObject({
         keptModule: 0,
         keptOther: 0,
         keptRegions: 0,
      });
      /** @type {object} The recording fake core of a second commit that removes the other walls too. */
      const removing = makeCore();
      await commit(scene, makeDraft(1), removing, { removeOtherWalls: true });
      expect(removing.calls.some((c) => c.type === 'delete')).toBe(false);
   });

   it('never deletes a hand-made shared wall or a hand-made region, even with removeOtherWalls', async () => {
      /** @type {object} Hand-made walls (two levels, every level, L1 alone), an own wall and two regions. */
      const scene = makeScene([
         makeWall('shared', false, [
            'L1',
            'L2',
         ]),
         makeWall('every', false, []),
         makeWall('mine', false),
         makeWall('a', true),
      ], undefined, [
         makeRegion('hand', undefined),
         makeRegion('R1', 'L1'),
      ]);
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await commit(scene, draftWithLinks(1, [makeLink()]), core, {
         removeOtherWalls: true,
         userAsked: true,
      });
      /** @type {string[]} Every uuid any delete call named. */
      const deleted = core.calls.filter((c) => c.type === 'delete').flatMap((c) => c.input.uuids);
      expect(deleted).toEqual([
         'Scene.S1.Wall.a',
         'Scene.S1.Wall.mine',
         'Scene.S1.Region.R1',
      ]);
      expect(deleted).not.toContain('Scene.S1.Wall.shared');
      expect(deleted).not.toContain('Scene.S1.Wall.every');
      expect(deleted).not.toContain('Scene.S1.Region.hand');
   });

   it('a draft with links and no runs commits; a draft with neither is DRAFT_EMPTY', async () => {
      /** @type {object} The recording fake core. */
      const core = makeCore();
      /** @type {object} The result of committing a draft that holds only a link. */
      const result = await commit(makeScene([]), draftWithLinks(0, [makeLink()]), core);
      expect(core.calls.map((c) => c.input.documentName)).toEqual(['Region']);
      expect(result).toMatchObject({
         created: 0,
         regionsCreated: 1,
      });
      await expect(commit(makeScene([]), draftWithLinks(0, []), makeCore())).rejects.toThrow(/^DRAFT_EMPTY/);
   });

   it('a link with fewer than two levels or a level the scene lacks refuses LINK_LEVELS_INVALID before any write',
      async () => {
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await expect(commit(makeScene([makeWall('a', true)]), draftWithLinks(1, [makeLink(['L1'])]), core))
         .rejects.toThrow(/^LINK_LEVELS_INVALID/);
      await expect(commit(makeScene([makeWall('a', true)]), draftWithLinks(1, [makeLink([
         'L1',
         'LX',
      ])]), core)).rejects.toThrow(/^LINK_LEVELS_INVALID/);
      expect(core.calls).toEqual([]);
   });

   it('a run whose levels name a level the scene lacks refuses LEVELS_INVALID before any write', async () => {
      /** @type {object} A draft whose one run is shared with a level the scene does not have. */
      const draft = makeDraft(1);
      draft.runs[0].levels = [
         'L1',
         'LX',
      ];
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await expect(commit(makeScene([makeWall('a', true)]), draft, core)).rejects.toThrow(/^LEVELS_INVALID/);
      expect(core.calls).toEqual([]);
   });

   it('a region create failure is COMMIT_FAILED and deletes nothing', async () => {
      /** @type {object} The core, refusing the second create call: the region create. */
      const core = makeCore({ failCreateAt: 1 });
      /** @type {object} A scene with an own wall and an own region that a finished commit would delete. */
      const scene = makeScene([makeWall('a', true)], undefined, [makeRegion('R1', 'L1')]);
      await expect(commit(scene, draftWithLinks(1, [makeLink()]), core)).rejects.toThrow(/^COMMIT_FAILED/);
      expect(core.calls.map((c) => c.type)).toEqual(['create']);
   });

   it('a refused delete keeps old walls and regions and reports deleteError, keptModule and keptRegions',
      async () => {
      /** @type {object} A scene holding one own wall and one own region of home L1. */
      const scene = makeScene([makeWall('a', true)], undefined, [makeRegion('R1', 'L1')]);
      /** @type {object} The core, refusing the delete. */
      const core = makeCore({
         failDelete: true,
         removeFrom: scene,
      });
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, draftWithLinks(1, [makeLink()]), core);
      expect(core.calls.map((c) => c.input.documentName)).toEqual([
         'Wall',
         'Region',
      ]);
      expect(result).toMatchObject({
         created: 1,
         regionsCreated: 1,
         deleted: 0,
         regionsDeleted: 0,
         keptModule: 1,
         keptRegions: 1,
      });
      expect(result.deleteError).toMatch(/^APPROVAL_DENIED: /);
      expect(result.note).toEqual(expect.any(String));
   });

   it('a delete that stops after the walls of a chunk holding walls and regions does not say the old ones are kept',
      async () => {
      /** @type {object} A scene holding one own wall and one own region of home L1, deleted in one call. */
      const scene = makeScene([makeWall('a', true)], undefined, [makeRegion('R1', 'L1')]);
      /** @type {object} The recording fake core. */
      const core = makeCore();
      // Wiretap's delete removes the walls of a call before its regions; a cancel before the region step, or a hook
      // refusing the regions, rejects the call after the walls are gone.
      core.deleteDocuments = async (input) => {
         core.calls.push({
            type: 'delete',
            input,
         });
         throw Object.assign(new Error('1 of 2 documents were deleted; a hook or the system cancelled the rest.'), {
            code: 'WRITE_NOT_APPLIED',
         });
      };
      /** @type {object} The result the commit returned. */
      const result = await commit(scene, draftWithLinks(1, [makeLink()]), core);
      expect(result.deleteError).toMatch(/^WRITE_NOT_APPLIED: /);
      expect(oldKeptClaims(result.note)).toEqual([]);
   });

   it('counts the walls a failed delete removed before it stopped as deleted', async () => {
      const scene = makeScene([makeWall('a', true)], undefined, [makeRegion('R1', 'L1')]);
      const core = makeCore();
      core.deleteDocuments = wallsThenFail(scene, core);
      const result = await commit(scene, draftWithLinks(1, [makeLink()]), core);
      expect(result.deleteError).toMatch(/^WRITE_NOT_APPLIED: /);
      expect(result).toMatchObject({
         deleted: 1,
         keptModule: 0,
         regionsDeleted: 0,
         keptRegions: 1,
      });
   });

   it('counts every wall of a second chunk that stopped after removing its wall', async () => {
      const walls = [];
      for (let i = 0; i < COMMIT_CHUNK + 1; i++) {
         walls.push(makeWall(`w${i}`, true));
      }
      const scene = makeScene(walls);
      const core = makeCore();
      core.deleteDocuments = wallsThenFail(scene, core, 1);
      const result = await commit(scene, makeDraft(1), core);
      expect(result.deleteError).toMatch(/^WRITE_NOT_APPLIED: /);
      expect(result.deleted).toBe(501);
      expect(result.keptModule).toBe(0);
      expect(core.calls.filter((c) => c.type === 'delete')).toHaveLength(2);
   });

   it('counts hand-made walls a failed delete removed', async () => {
      const scene = makeScene([
         makeWall('a', true),
         makeWall('b', false),
         makeWall('c', false),
      ], undefined, [makeRegion('R1', 'L1')]);
      const core = makeCore();
      core.deleteDocuments = wallsThenFail(scene, core);
      const result = await commit(scene, draftWithLinks(1, [makeLink()]), core, {
         removeOtherWalls: true,
         userAsked: true,
      });
      expect(result.deleteError).toMatch(/^WRITE_NOT_APPLIED: /);
      expect(result).toMatchObject({
         deleted: 3,
         keptModule: 0,
         keptOther: 0,
         regionsDeleted: 0,
         keptRegions: 1,
      });
   });
});

describe('map_commit', () => {
   it('reads the draft under the target key and the window style setting', async () => {
      /** @type {object[]} The commit inputs seen. */
      const seen = [];
      /** @type {object} The target the resolver returns. */
      const target = makeTarget(makeScene([]));
      /** @type {object} The recording fake core. */
      const core = {};
      await mapCommitHandler({ userAsked: true }, { core }, {
         resolve: () => target,
         store: { get: (key) => ({ key }) },
         readWindowStyle: () => 'closeup',
         commit: async (input) => {
           seen.push(input);
           return {};
         },
      });
      expect(seen[0]).toMatchObject({
         target,
         draft: { key: 'S1.L1' },
         core,
         windowStyle: 'closeup',
         userAsked: true,
      });
   });
   it('map_commit passes the home level, so every created wall flag has home', async () => {
      /** @type {object} The target level L1 of an empty scene. */
      const target = makeTarget(makeScene([]));
      /** @type {object} The recording fake core. */
      const core = makeCore();
      await mapCommitHandler({}, { core }, {
         resolve: () => target,
         store: { get: () => makeDraft(2) },
         readWindowStyle: () => 'clear',
         commit: commitDraft,
      });
      /** @type {object[]} The wall data of every create call. */
      const created = core.calls.filter((c) => c.type === 'create').flatMap((c) => c.input.data);
      expect(created).toHaveLength(2);
      expect(created.every((wall) => wall.flags['wiretap-markup'].home === 'L1')).toBe(true);
   });
});
