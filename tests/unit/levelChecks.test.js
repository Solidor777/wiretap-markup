import { describe, it, expect } from 'vitest';
import { linkRows, sharedRows } from '~/check/levelChecks.js';

/**
 * Build a check row from its parts, so each expected row reads on one line.
 * @param {...(string | number)} parts - The row kind, then its ids.
 * @returns {(string | number)[]} The parts as one array.
 */
function row(...parts) {
   return parts;
}

/**
 * Build a flat point list from numbers, so each polyline reads on one line.
 * @param {...number} numbers - The flat [x0, y0, x1, y1, ...] vertices in scene px.
 * @returns {number[]} The points.
 */
function pts(...numbers) {
   return numbers;
}

/**
 * Build a list of level ids, so each list reads on one line.
 * @param {...string} ids - The level ids.
 * @returns {string[]} The ids as one array.
 */
function ids(...ids) {
   return ids;
}

/**
 * Build the level context of a check of level L1 in a scene of levels L1 and L2, with a 25 px merge tolerance.
 * @param {object} [over] - Fields that replace the defaults.
 * @returns {import('~/check/levelChecks.js').LevelContext} The context with the fields replaced.
 */
function context(over = {}) {
   return {
      levelId: 'L1',
      levelIds: ids('L1', 'L2'),
      others: [],
      walls: () => [],
      tolerance: 25,
      ...over,
   };
}

/**
 * Build a run.
 * @param {string} id - The id, r<n>.
 * @param {number[]} points - The flat vertices in scene px.
 * @param {{ kind?: string, openings?: object[], levels?: 'all' | string[] }} [options] - The kind (wall by default),
 * the openings (none by default) and the levels (the home level alone by default).
 * @returns {import('~/draft/model.js').Run} The run, with a levels field only when given.
 */
function run(id, points, options = {}) {
   /** @type {import('~/draft/model.js').Run} The run without levels. */
   const built = {
      id,
      kind: options.kind ?? 'wall',
      points,
      openings: options.openings ?? [],
   };
   if (options.levels !== undefined) {
      built.levels = options.levels;
   }
   return built;
}

/**
 * Build an opening.
 * @param {string} id - The id, o<n>.
 * @param {number} from - The start offset along the run in px.
 * @param {number} to - The end offset along the run in px.
 * @param {string} kind - One of unknown, door, secret, window or gap.
 * @returns {import('~/draft/model.js').Opening} The opening with no window fields.
 */
function opening(id, from, to, kind) {
   return {
      id,
      from,
      to,
      kind,
   };
}

/**
 * Build a stairs link.
 * @param {string} id - The id, k<n>.
 * @param {string[]} levels - The levels the link joins.
 * @param {number[]} [points] - The outline; the square from 100 to 200 by default.
 * @returns {import('~/draft/model.js').Link} A link of kind stairs.
 */
function link(id, levels, points = pts(100, 100, 200, 100, 200, 200, 100, 200)) {
   return {
      id,
      points,
      levels,
      kind: 'stairs',
   };
}

/**
 * Build a draft from runs and links.
 * @param {import('~/draft/model.js').Run[]} runs - The runs the draft holds.
 * @param {import('~/draft/model.js').Link[]} [links] - The links, none by default.
 * @returns {import('~/draft/model.js').Draft} The draft with fresh id counters.
 */
function draftOf(runs, links = []) {
   return {
      runs,
      links,
      nextRun: runs.length + 1,
      nextOpening: 10,
      nextLink: links.length + 1,
   };
}

/**
 * Build a committed wall.
 * @param {string} id - The wall document id.
 * @param {number[]} c - The wall's end points [x0, y0, x1, y1] in scene px.
 * @param {{ move?: number, door?: number }} [options] - Its movement restriction (20 by default) and door type
 * (0 by default).
 * @returns {{ id: string, c: number[], move: number, door: number }} The wall.
 */
function committed(id, c, options = {}) {
   return {
      id,
      c,
      move: options.move ?? 20,
      door: options.door ?? 0,
   };
}

/**
 * Sort rows by their text, so a test does not pin the order rows of one kind come in.
 * @param {(string | number)[][]} rows - The check rows to sort.
 * @returns {(string | number)[][]} A sorted copy.
 */
function sorted(rows) {
   return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe('linkRows', () => {
   it('link-levels: a link with one level, or a level the scene lacks', () => {
      /** @type {import('~/draft/model.js').Draft} Three links: one level, an unknown level, two known levels. */
      const draft = draftOf([], [
         link('k1', ids('L1')),
         link('k2', ids('L1', 'LX')),
         link('k3', ids('L1', 'L2')),
      ]);
      expect(linkRows(draft, context()).levels).toEqual([
         row('link-levels', 'k1'),
         row('link-levels', 'k2'),
      ]);
   });

   it('link-wall: the outline crosses a committed wall on one of its levels', () => {
      /** @type {import('~/draft/model.js').Draft} The link k1 on L1 and L2. */
      const draft = draftOf([], [link('k1', ids('L1', 'L2'))]);
      /**
       * List the committed walls of a level: W1 on L2 crosses the square's top and bottom edges.
       * @param {string} id - The level id.
       * @returns {object[]} The walls on that level.
       */
      const walls = (id) => (id === 'L2' ? [committed('W1', pts(150, 50, 150, 250))] : []);
      expect(linkRows(draft, context({ walls })).walls).toEqual([row('link-wall', 'k1', 'L2', 'W1')]);
   });

   it('link-wall ignores doors, walls that do not block movement and walls that only touch the outline', () => {
      /** @type {import('~/draft/model.js').Draft} The link k1 on L1 and L2. */
      const draft = draftOf([], [link('k1', ids('L1', 'L2'))]);
      /**
       * List the same three walls on every level: a door, a wall with no movement restriction, a touching wall.
       * @returns {object[]} The three walls.
       */
      const walls = () => [
         committed('W1', pts(150, 50, 150, 250), { door: 1 }),
         committed('W2', pts(150, 50, 150, 250), { move: 0 }),
         committed('W3', pts(250, 150, 200, 150)),
      ];
      expect(linkRows(draft, context({ walls })).walls).toEqual([]);
   });

   it('link-wall: drafted runs of every draft on the level, named <home>:<run>', () => {
      /** @type {import('~/draft/model.js').Draft} The checked L1 draft: k1, a home-only run and a run on L1 and L2. */
      const draft = draftOf([
         run('r1', pts(150, 50, 150, 250)),
         run('r2', pts(120, 50, 120, 250), { levels: ids('L1', 'L2') }),
      ], [link('k1', ids('L1', 'L2'))]);
      /** @type {{ levelId: string, draft: import('~/draft/model.js').Draft }[]} The L2 and L3 drafts in memory. */
      const others = [
         {
            levelId: 'L2',
            draft: draftOf([
               run('r4', pts(150, 50, 150, 250)),
               run('r5', pts(180, 50, 180, 250), { levels: 'all' }),
            ]),
         },
         {
            levelId: 'L3',
            draft: draftOf([run('r6', pts(160, 50, 160, 250))]),
         },
      ];
      /** @type {(string | number)[][]} The link-wall rows. */
      const rows = linkRows(draft, context({
         levelIds: ids('L1', 'L2', 'L3'),
         others,
      })).walls;
      expect(sorted(rows)).toEqual(sorted([
         row('link-wall', 'k1', 'L1', 'L1:r1'),
         row('link-wall', 'k1', 'L1', 'L1:r2'),
         row('link-wall', 'k1', 'L2', 'L1:r2'),
         row('link-wall', 'k1', 'L2', 'L2:r4'),
         row('link-wall', 'k1', 'L1', 'L2:r5'),
         row('link-wall', 'k1', 'L2', 'L2:r5'),
      ]));
   });

   it('link-wall skips curtain runs and the door, secret, gap and unknown spans of a run', () => {
      /** @type {import('~/draft/model.js').Draft} Runs crossing the square at offsets 50 and 150 along each run. */
      const draft = draftOf([
         run('r1', pts(110, 50, 110, 250), { kind: 'curtain' }),
         run('r2', pts(130, 50, 130, 250), {
            openings: [
               opening('o1', 40, 60, 'door'),
               opening('o2', 140, 160, 'gap'),
            ],
         }),
         run('r3', pts(150, 50, 150, 250), {
            openings: [
               opening('o3', 40, 60, 'secret'),
               opening('o4', 140, 160, 'unknown'),
            ],
         }),
         run('r4', pts(170, 50, 170, 250), {
            openings: [
               opening('o5', 40, 60, 'window'),
               opening('o6', 140, 160, 'window'),
            ],
         }),
         run('r5', pts(190, 50, 190, 250), { kind: 'fence' }),
      ], [link('k1', ids('L1', 'L2'))]);
      expect(sorted(linkRows(draft, context()).walls)).toEqual(sorted([
         row('link-wall', 'k1', 'L1', 'L1:r4'),
         row('link-wall', 'k1', 'L1', 'L1:r5'),
      ]));
   });
});

describe('sharedRows', () => {
   it('shared: runs of two drafts within the tolerance, same kind', () => {
      /** @type {import('~/draft/model.js').Draft} The checked L1 draft. */
      const draft = draftOf([run('r1', pts(0, 0, 500, 0))]);
      /** @type {{ levelId: string, draft: import('~/draft/model.js').Draft }[]} The L2 draft in memory. */
      const others = [{
         levelId: 'L2',
         draft: draftOf([
            run('r7', pts(0, 20, 500, 20)),
            run('r8', pts(0, 30, 500, 30)),
            run('r9', pts(0, 0, 500, 0), { kind: 'fence' }),
            run('r10', pts(500, 0, 0, 0)),
            run('r11', pts(0, 0, 200, 0)),
         ]),
      }];
      expect(sharedRows(draft, context({ others }))).toEqual([
         row('shared', 'r1', 'L2', 'r7'),
         row('shared', 'r1', 'L2', 'r10'),
      ]);
   });

   it('shared: a run another draft already shares still gets a row for the duplicate', () => {
      /** @type {import('~/draft/model.js').Draft} The checked L1 draft, its run already on L1 and L2. */
      const draft = draftOf([run('r1', pts(0, 0, 500, 0), { levels: ids('L1', 'L2') })]);
      /** @type {{ levelId: string, draft: import('~/draft/model.js').Draft }[]} The L2 draft in memory. */
      const others = [{
         levelId: 'L2',
         draft: draftOf([run('r7', pts(0, 0, 500, 0))]),
      }];
      expect(sharedRows(draft, context({ others }))).toEqual([row('shared', 'r1', 'L2', 'r7')]);
   });

   it('shared: no rows when no other draft is held', () => {
      /** @type {import('~/draft/model.js').Draft} The checked L1 draft. */
      const draft = draftOf([run('r1', pts(0, 0, 500, 0))]);
      expect(sharedRows(draft, context())).toEqual([]);
   });
});
