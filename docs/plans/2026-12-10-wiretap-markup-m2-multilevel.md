# wiretap-markup M2: multi-level maps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: `parallel-subagent-development` (with `dispatching-sdd-agents`). Steps
> use checkbox (`- [ ]`) syntax for tracking. Every task text below is written to be its implementer's whole brief; the
> dispatcher adds the Global Constraints section to each brief.

**Execution method:** parallel (`parallel-subagent-development`), in two phases. Phase 1 (T1 to T7) writes every
failing test of the milestone and shows each one failing for the stated reason. Phase 2 (I1 to I7) does all the work,
then runs every test together, then updates the documents. Agents of one phase may run at the same time; no phase-2
task starts before every phase-1 task has landed and its review group has passed. Owner, 2026-12-05: "first build the
failing tests, make sure they all fail, do all the work, then test them all" and "Multiple agents can run at once, but
they should all either be building tests, or doing work, and never both at the same time."

**Goal:** An agent can mark stairs and ladders between the levels of a scene, mark walls as shared by several levels
or every level, see where two level drafts hold the same wall, and commit; stairs become Foundry regions with the
change-level behaviour, a shared wall is written once with its levels, and a re-commit replaces only the tool's own
walls and regions. `map_view` draws through Wiretap's core renderer.

**Architecture:** The draft gains `links` (polygons with levels and a kind) and an optional `levels` on runs; the
in-memory store lists every draft of a scene. `map_check` adds link and shared-wall rows, comparing the drafts of
the scene held in memory with a merge tolerance read from a new world setting. `map_commit` writes each run piece once
with the run's levels, one region per link, and replaces only walls and regions whose flag names the committed level as
their home level. `map_view` becomes a thin call to `ctx.core.viewScene` with a `draw` callback that paints the draft;
markup's own renderer, lattice and encoder are removed.

**Tech Stack:** JavaScript ES2022, Foundry VTT v14 (source 14.365 at `FV`, e2e server 14.370; Region, RegionBehavior
`changeLevel`, Wall `levels`), Wiretap plugin API version 1 (`ctx.core.viewScene`, `createDocuments`,
`deleteDocuments`), Vite 8, vitest 4 (node environment), Playwright 1.60 (headless, Wiretap's gate sidecar, the MCP
SDK client).

**Spec:** `docs/specs/2026-12-05-wiretap-markup-m2-multilevel-design.md` in this repository (approved 2026-12-05; §6.4,
§8 and §9 carry owner rulings of 2026-12-10). Owner's words: `C:/Users/emper/.claude/work/markup-m25/user-words.md`.
Wiretap numbers this milestone M25 (`W/docs/PLAN.md:1026`).

**Roots used below:**
- `R` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup` (this repository; branch `m25-multilevel`).
- `W` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap` (Wiretap; read only, except I6 runs its tests
  and I7 edits two of its documents).
- `FV` = `C:/FoundryVTT/V14/foundry` (Foundry v14 source; read only).
- `SK` = `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-markup` (the codebase skill).

Every path in a task is relative to `R` unless it starts with `W/`, `FV/`, `SK/` or a drive letter.

## Global Constraints

Include this whole section in every task's dispatch; every task's requirements include it.

- The owner asked for the multi-level milestone as the spec designs it (spec §1 to §9) and for one ruling: "Make the
  merge tolerance a setting default to 0.5 grid spaces". Build only what the task names. If a task seems to need more
  (a new file, option, helper or test not listed), stop and report it; do not build it.
- Phase rule: a phase-1 task writes test files only (and the e2e helpers it lists) and runs them to show they fail. A
  phase-2 task writes product code only and does not edit a phase-1 test; a test that looks wrong stops the lane and is
  reported with the test name, what it asserts and why it looks wrong.
- Anti-goals (spec §2): a re-commit never deletes a wall or region the GM made by hand (auto walls count as hand-made),
  and a shared wall is never copied per level.
- Platform: Foundry VTT v14 only. Plain JavaScript, no Svelte, no styles. No new dependency (stop and report if one
  seems needed). `src/` imports nothing from Wiretap; it uses only the hook `wiretap.registerTools`
  (`api.apiVersion === 1`, `registerTool`, `registerSkill`) and in handlers `ctx.core`, `ctx.shape`, `ctx.dom`,
  `ctx.signal`. Foundry's own globals (`game`, `ui`, `foundry`, `Hooks`, `document`) are not Wiretap surface.
- Every refusal of this module is a `MarkupError(code, text)` from `src/errors.js` (message `CODE: text`, short),
  because Wiretap cuts any other error message to 256 UTF-8 bytes and reports it as `OP_FAILED`. Wording is the
  builder's unless a task pins it.
- Positions are Foundry scene coordinates (the canvas including the padding offset, the numbers `Wall.c` stores).
- No aliases, shims, migrations or deprecation paths (Wiretap and this module are unpublished): walls committed before
  this milestone carry no home level and are not migrated (see the controller calls).
- Size and complexity rules warn, never refuse (owner: "At most a warning."). A limit that protects a process from
  hanging or crashing refuses and also warns. This milestone adds no such limit.
- Every line of every tracked file is at most 120 characters (`tests/unit/lineWidth.test.js` fails otherwise), Markdown
  tables included; `package-lock.json` is the only file skipped.
- Code style (Wiretap's): multi-line `{}` for every conditional scope; objects with more than one property and arrays
  with more than one entry are multi-line; every variable has a JSDoc type and a one-line comment; every function has a
  JSDoc block with purpose, typed params (`{Type} [optional] - description`), typed return and `@throws`. Comments say
  what the code does or why, in the present tense; no task, plan or spec references, no history; only a plain `TODO:`
  marker, logged in `docs/TODO.md`. `src/log.js` is the only console sink; no `console.log`, no dynamic import. Cite
  the Foundry source (path and line) for every Foundry rule the code mirrors.
- Nothing deletes files permanently: remove a tracked file with `trash <path>` (forward slashes; check it is gone),
  then `git add <path>`. Never `rm`, `git rm`, `unlink`, `rmSync` or `rimraf`. Debug output goes to `debug/dumps/`.
- e2e: headless only, one worker; never the Playwright MCP `browser_*` tools. One e2e run at a time on this machine
  (Wiretap's and titan's included). Every wait inside a loaded page (`expect.poll`, `waitForFunction`, `toPass`,
  `toBeVisible`, explicit `timeout:`) is at most 1,000 ms, except world boot, login, page reload, the build, per-test
  limits and a wait on Foundry drawing a scene's canvas. A wait that needs longer is a defect to report, not a limit to
  raise. Scenes are created with `active: false` unless the test needs the canvas drawn (Foundry activates the first
  scene created when none is active). Documents the e2e creates are valid, named with the prefix
  `Wiretap Markup E2E ` and removed in a `finally` or `afterEach`.
- One-at-a-time resources (Wiretap's `.claude/CLAUDE.md` "Shared resources"): the live Foundry server on :30000 with
  sidecar ports 31416 to 31419 (free when `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State
  Listen` returns nothing and no other e2e run, this project's, Wiretap's or titan's, is active); `dist/` of this
  repository and of Wiretap (the e2e global setup builds both); the shared Foundry `Data/modules` folder and the
  `test-titan` world's module configuration (no e2e run in progress).
- Tests make no assertion on wall-clock duration (`tests/unit/noWallClockBounds.test.js`).
- Shell on this machine: no `grep`, `sed` or heredocs in Bash; use the Grep tool or `rg`, Read with offset and limit,
  and Write. Absolute paths for .NET file APIs.
- Before reading or editing this module's files, invoke `wiretap:wiretap-markup`; code wins over skills.
- Commit each task when its own checks pass, the message ending with the two lines
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01GuTjnVkCtNrh5CKHrTD4rX`. Do not push.
- Bugs found go to `docs/OPEN_BUGS.md`, deferrals to `docs/TODO.md`; report each one in the task report at once.

## Review Focus

1. **A second level's commit next to a shared wall.** The ground floor commits a run marked for both floors; then the
   upper floor's draft, which does not hold it, commits. The shared wall stays, is not counted toward the hand-made
   ask and is not deleted, even with `removeOtherWalls`. Pinned by T4 (`commit.test.js`): `'a commit of another level
   leaves a shared wall and the regions of another home alone and uncounted'`.
2. **Walls the tool committed before this milestone** (flag `{ run }` with no `home`). They are not the tool's own
   under the home rule and are never deleted by a commit, nor counted as hand-made. Pinned by T4: `'a tool wall with
   another home or no home is neither own nor counted as hand-made'`.
3. **A level deleted after a link was drafted.** `map_check` reports `link-levels` for it, and `map_commit` refuses
   `LINK_LEVELS_INVALID` before anything is written. Pinned by T3 (`levelChecks.test.js`): `'link-levels: a link with
   one level, or a level the scene lacks'`, and T4: `'a link with fewer than two levels or a level the scene lacks
   refuses LINK_LEVELS_INVALID before any write'`.
4. **The merge tolerance on a gridless scene, and a stored value out of range.** The tolerance is the setting times
   `scene.dimensions.size` (kept on gridless scenes); a stored value outside 0 to 5 or not a number reads as 0.5.
   Pinned by T3: `'passes the other drafts of the scene, the scene level ids and the tolerance in scene px'`,
   `'shared: runs of two drafts within the tolerance, same kind'` and `'readMergeTolerance returns a stored number from
   0 to 5 and 0.5 for anything else'`.
5. **Map deletes set to Always deny on a re-commit with links.** The new walls and regions are created, the earlier
   own walls and regions stay, the result names the refusal, and walls and regions are asked about in one delete list
   (one GM question per chunk under Ask). Pinned by T4: `'creates walls, then one region per link, then deletes own
   walls and own regions in one delete list'` and `'a refused delete keeps old walls and regions and reports
   deleteError, keptModule and keptRegions'`.

## Model/Effort directives

- Plan written by sdd-plan-writer-opus (owner chose a dispatched plan writer).
- Execution method: parallel (parallel-subagent-development), two phases.
- Loop owner: the mainline session (controller), not `sdd-dispatcher`; the owner is away and authorised running the
  plan when it lands.
- Phase-1 test tasks (T1 to T7): `wiretap:wiretap-coder`.
- Phase-2 client tasks (I1, I2, I3, I4; `src/**/*.js`, `lang/en.json`): `wiretap:foundry-module-dev`.
- Phase-2 other tasks (I5 guide skill, I6 every test together, I7 documents): `wiretap:wiretap-coder`.
- Per review group: `wiretap:wiretap-spec-reviewer`, then `wiretap:wiretap-code-reviewer`; at most three fix rounds per
  group, then stop and report with a diagnosis (`dispatching-sdd-agents`, "Stuck Dispatch Loops").
- Final whole-branch review after I7: `sdd-final-reviewer`, its dispatch carrying the Global Constraints above and
  Wiretap's project rules (`W/.claude/CLAUDE.md`), since it starts without any `CLAUDE.md`.
- Never pass `model` or `effort` on a dispatch to these agents; their frontmatter fixes them. A BLOCKED or
  complexity-flagged report is re-dispatched one rung up the `dispatching-sdd-agents` ladder.

## Buddy-check directives

Run `buddy-checking` (two blind reviewers, then a debate) with `wiretap:wiretap-spec-reviewer` and
`wiretap:wiretap-code-reviewer` as the two reviewers, in place of the single group review, on this safety-boundary
pair:

- I4 with T4: the commit replacement rules. The check confirms the tool deletes only walls and regions whose flag
  names the committed level as home (never a hand-made wall or region, auto walls included, never a wall or region of
  another home or with no home), that a shared hand-made wall is never deleted even with `removeOtherWalls`, that every
  delete goes through `ctx.core.deleteDocuments` (so it asks under `mapDeletes`) after every create, and that every
  refusal (`DRAFT_EMPTY`, `OPENING_UNCLASSIFIED`, `WINDOW_STYLE_NEEDED`, `LEVELS_INVALID`, `LINK_LEVELS_INVALID`,
  `OTHER_WALLS_ASK`) comes before any write.

Every other task gets the ordinary group review.

---

## File structure

- `src/draft/links.js` (new): the link ops (`link`, and `delete`, `move`, `insert`, `set` on a link) and the
  reading of a `levels` list, called by `applyEdits`.
- `src/draft/opInput.js` (new): the op-reading helpers (`readPoints`, `readIndex`, `fail`, `isNumber`) moved out of
  `model.js`, and `readLevelList`, shared by `model.js` and `links.js`.
- `src/draft/model.js`: draft shape (`links`, `nextLink`), run `levels`, op dispatch, `set` on runs, `split` and
  `join` carrying levels.
- `src/draft/store.js`: `forScene(sceneId)`.
- `src/view/draftLayer.js` (new): `drawDraft`, the draft layer painted through core's `draw` hook.
- `src/view/walls.js`: keeps `KIND_COLORS` (plus `link`) and `wallsOnLevel`; `wallKind` goes (core colours walls).
- Removed with `trash`: `src/view/render.js`, `src/view/plan.js`, `src/view/encode.js` and their tests
  `tests/unit/plan.test.js`, `tests/unit/encode.test.js`. The `Region` typedef moves to `src/scene/target.js`.
- `src/check/levelChecks.js` (new): `link-levels`, `link-wall` and `shared` rows.
- `src/check/checks.js`: `runChecks` takes the level context and appends the three row kinds.
- `src/settings.js`, `src/constants.js`, `lang/en.json`: the merge tolerance setting.
- `src/commit/regionData.js` (new): region data of the links.
- `src/commit/wallData.js`: wall `levels` from the run, `home` in the flag.
- `src/commit/commit.js`: own walls and regions by home level, regions created and replaced.
- Tools: `src/tools/mapView.js` (thin), `mapEdit.js` (bounds, result, schema), `mapCheck.js` (context, setting),
  `mapCommit.js` (description).
- `skills/wiretap-markup/SKILL.md`, `reference.md`: the guide skill.
- New tests: `tests/unit/draftLevels.test.js`, `draftLayer.test.js`, `levelChecks.test.js`, `regionData.test.js`,
  `tests/e2e/multilevel.spec.js`.

Interfaces every task can rely on (each task repeats what it uses):

~~~js
// src/draft/model.js
/** @typedef {'stairs' | 'ladder'} LinkKind */
/** @typedef {{ id: string, points: number[], levels: string[], kind: LinkKind }} Link
 *   id 'k<n>'; points a flat polygon of at least 6 integers (closed implicitly); levels as the agent gave them */
/** Run gains: levels?: 'all' | string[]  (absent: the home level only; a stored list always holds the home level
 *   and at least one other level) */
/** @typedef {{ runs: Run[], links: Link[], nextRun: number, nextOpening: number, nextLink: number }} Draft */
/** @typedef {{ width: number, height: number, gridSize: number, levelId: string, levelIds: string[] }} EditBounds
 *   levelId: the home level of the draft; levelIds: every level id of the scene */
export function createDraft() {}  // => { runs: [], links: [], nextRun: 1, nextOpening: 1, nextLink: 1 }
export function applyEdits(draft, ops, bounds) {}  // unchanged signature; EditOp gains levels?: string[]
// src/draft/links.js
export const LINK_KINDS = ['stairs', 'ladder'];
// src/draft/store.js
//   createDraftStore() gains forScene(sceneId) => { levelId: string, draft: Draft }[]  (insertion order)
// src/view/draftLayer.js
export function drawDraft(context2d, transform, draft) {}
//   (CanvasRenderingContext2D, { toImage(x, y) => [px, py], region, scale }, Draft | undefined) => void
// src/view/walls.js
export const KIND_COLORS = { /* existing eight */ link: '#ff8c00' };
// src/constants.js
export const SETTING_MERGE_TOLERANCE = 'mergeTolerance';
export const MERGE_TOLERANCE_DEFAULT = 0.5;   // grid spaces
export const MERGE_TOLERANCE_MAX = 5;         // grid spaces
// src/settings.js
export function readMergeTolerance(settings = game.settings) {}  // => number of grid spaces, 0 to 5
// src/check/levelChecks.js
/** @typedef {object} LevelContext
 * @property {string} levelId - The home level of the checked draft.
 * @property {string[]} levelIds - Every level id of the scene.
 * @property {{ levelId: string, draft: Draft }[]} others - The scene's other drafts held in memory.
 * @property {(levelId: string) => object[]} walls - The committed walls on a level (wallsOnLevel).
 * @property {number} tolerance - The merge tolerance in scene px. */
export function linkRows(draft, context) {}    // => { levels: IssueRow[], walls: IssueRow[] }
export function sharedRows(draft, context) {}  // => IssueRow[]
// src/check/checks.js
export function runChecks(draft, target, context) {}  // context: LevelContext; ROW_KINDS gains three kinds
// src/commit/wallData.js
//   WallOptions gains home?: string (map_commit passes the level id; auto walls passes none)
export function wallLevels(run, levelId) {}  // => string[]: [] for 'all', the list, else [levelId]
// src/commit/regionData.js
export const LINK_ACTIONS = { stairs: 'walk', ladder: 'climb' };
export function linksToRegionData(links, { levelId }) {}  // => object[] (one Region data object per link)
// src/commit/commit.js
export function levelWalls(scene, levelId) {}    // => { own, other, everyLevel } (own by home flag)
export function levelRegions(scene, levelId) {}  // => object[]: regions whose flag home is levelId
export async function commitDraft({ target, draft, core, windowStyle, userAsked, removeOtherWalls, reason }) {}
//   => { created, deleted, keptModule, keptOther, regionsCreated, regionsDeleted, keptRegions, progress,
//        deleteError?, note? }
~~~

Check rows (arrays, as today): `['link-levels', linkId]`, `['link-wall', linkId, levelId, ref]` where `ref` is a
committed wall's document id or `'<homeLevelId>:<runId>'` for a drafted run, and `['shared', runId, otherLevelId,
otherRunId]`. Report order: `unknown`, `loose`, `unhosted`, `sealed`, `leak`, `inside`, `link-levels`, `link-wall`,
`shared`; `issues` keeps at most 40 rows (`ISSUE_ROWS_MAX`), `counts` counts every row of all nine kinds.

Flags (controller call): a wall `map_commit` writes carries `flags['wiretap-markup'] = { home, run, opening? }`; a
region it writes carries `{ home, link }`; an auto wall keeps `{ source: 'auto', run, opening? }` with no `home`.

MarkupError codes this milestone adds: `LEVELS_INVALID` (map_edit and map_commit), `LINK_LEVELS_INVALID`
(map_commit). It reuses `POINTS_INVALID`, `POINT_OUTSIDE`, `KIND_INVALID`, `FIELD_INVALID`, `ID_UNKNOWN`,
`INDEX_INVALID`, `DRAFT_EMPTY`, `COMMIT_FAILED`, `SCENE_NOT_FOUND`, `LEVEL_NOT_FOUND`.

---

# Phase 1: failing tests

Every phase-1 task ends the same way: each new or changed test is run and fails for the reason the task states (a
missing module, a missing export, an old behaviour), never for a syntax or setup error in the test itself. A test that
passes before phase 2 stops the lane and is reported, except a test the task names as pinning kept behaviour. Each
task also searches all of `tests/` (Grep tool or `rg`) for existing tests that pin the old behaviour it replaces, or
that set up state the new code path reads, and changes them in the same task: phase-2 builders may not edit tests. A
file that search finds which another phase-1 task lists is left to that task. Phase-1 tasks do not run the e2e specs
they write; T7 runs them once, on the live Foundry server.

### T1: Draft model tests (levels and links)

Context: spec §6.2 adds a draft shape `link` (stairs walk, ladders climb) with the op `link` and the existing
`delete`, `move`, `insert`, `set` extended to links; spec §6.3 gives runs `levels` (absent, a list, or all) changed by
`set`; spec §9 makes the draft a link or run is drawn on its home level and requires a run's levels to hold it. This
task writes the failing tests of the draft model, the store and `map_edit`. Load skill `wiretap:wiretap-markup`.

**Files:**
- Create: `tests/unit/draftLevels.test.js`
- Modify: `tests/unit/model.test.js` (the `createDraft` shape test, line 38), `tests/unit/mapEdit.test.js`,
  `tests/unit/store.test.js`, and any other test its search finds that builds a draft literal `map_edit` reads

**Interfaces:**
- Consumes (written in I1): `createDraft`, `applyEdits(draft, ops, bounds)` of `src/draft/model.js` with
  `EditBounds { width, height, gridSize, levelId, levelIds }`; `createDraftStore().forScene(sceneId)`;
  `mapEditHandler(args, ctx, deps)` returning `{ applied, created, runs, openings, links }` (File structure).
- Test setup: `const BOUNDS = { width: 2000, height: 1600, gridSize: 50, levelId: 'L1', levelIds: ['L1', 'L2', 'L3']
  }` (multi-line in the file); refusals are matched as `/^CODE: ops\[<index>\] /`, as `model.test.js` does.

- [ ] **Step 1: Write the tests** (in `draftLevels.test.js` unless marked)

~~~js
it('link adds k1 with its points and levels, kind stairs by default', () => {
   const { draft, created } = applyEdits(createDraft(), [{ op: 'link', points: [100, 100, 200, 100, 200, 200],
      levels: ['L1', 'L2'] }], BOUNDS);
   expect(created).toEqual(['k1']);
   expect(draft.links).toEqual([{ id: 'k1', points: [100, 100, 200, 100, 200, 200], levels: ['L1', 'L2'],
      kind: 'stairs' }]);
   expect(draft.nextLink).toBe(2);
});
it('link takes kind ladder and refuses another kind with KIND_INVALID', () => {});  // 'door' -> KIND_INVALID
it('link needs an even count of at least 6 numbers inside the canvas', () => {
   // [100, 100, 200, 100] -> POINTS_INVALID; [100, 100, 200, 100, 200] -> POINTS_INVALID;
   // [100, 100, 200, 100, 200, 1700] -> POINT_OUTSIDE (height 1600)
});
it('link levels must be a list of distinct, non-empty strings: LEVELS_INVALID', () => {
   // no levels, levels 'L1', levels ['L1', 'L1'], levels ['L1', ''] -> each LEVELS_INVALID
});
it('a link may hold one level or a level the scene lacks; map_check reports those', () => {
   // levels ['L1'] and levels ['L1', 'LX'] are both applied unchanged
});
it('delete, move, insert and set change a link', () => {
   // start: link k1 [100, 100, 200, 100, 200, 200]
   // { op: 'move', id: 'k1', at: 1, points: [250, 100] } -> points [100, 100, 250, 100, 200, 200]
   // { op: 'insert', id: 'k1', at: 3, points: [100, 200] } -> 8 numbers, ending 100, 200
   // { op: 'set', id: 'k1', kind: 'ladder', levels: ['L1', 'L3'] } -> kind 'ladder', levels ['L1', 'L3']
   // { op: 'delete', id: 'k1' } -> draft.links is []
});
it('move and insert on a link refuse an index outside its points with INDEX_INVALID', () => {});  // at 3 on 3 points
it('set on a link refuses style, spaces and inside, and needs kind or levels: FIELD_INVALID', () => {});
it('split, join and opening refuse a link id with ID_UNKNOWN', () => {});
it('set levels on a run stores the list, all, or nothing for the home level alone', () => {
   // run r1 from add; { op: 'set', id: 'r1', levels: ['L1', 'L2'] } -> run.levels ['L1', 'L2']
   // levels ['all'] -> run.levels === 'all'; levels ['L1'] -> 'levels' in run is false
});
it('set levels refuses a list without the home level, a level the scene lacks, or all with another id', () => {
   // ['L2'], ['L1', 'LX'], ['all', 'L2'], [] -> each LEVELS_INVALID
});
it('set on a run takes kind or levels, and refuses an op with neither: FIELD_INVALID', () => {});
it('add takes levels with the rules of set', () => {
   // { op: 'add', points: [0, 0, 100, 0], levels: ['all'] } -> run.levels === 'all';
   // { op: 'add', points: [0, 0, 100, 0], levels: ['L2'] } -> LEVELS_INVALID
});
it('split keeps the levels on both halves; join keeps the levels of the run named by id', () => {});
// model.test.js, the createDraft test:
expect(createDraft()).toEqual({ runs: [], links: [], nextRun: 1, nextOpening: 1, nextLink: 1 });
// store.test.js:
it('forScene lists the drafts of one scene with their level ids, in the order they were stored', () => {
   // set 'S1.L1' a, 'S2.L1' c, 'S1.L2' b -> forScene('S1') toEqual [{ levelId: 'L1', draft: a },
   //   { levelId: 'L2', draft: b }]; forScene('S3') toEqual []
});
// mapEdit.test.js (the fake target's scene gains levels [{ id: 'L1' }, { id: 'L2' }]):
it('passes the home level and the scene level ids to the edit', async () => {
   // ops [{ op: 'add', points: [0, 0, 100, 0] }, { op: 'set', id: 'r1', levels: ['L1', 'L2'] },
   //   { op: 'link', points: [10, 10, 60, 10, 60, 60], levels: ['L1', 'L2'] }]
   expect(result).toEqual({ applied: 3, created: ['r1', 'k1'], runs: 1, openings: 0, links: 1 });
   // and ops [{ op: 'add', points: [0, 0, 100, 0] }, { op: 'set', id: 'r1', levels: ['L2'] }] rejects
   //   /^LEVELS_INVALID/ and stores nothing
});
// mapEdit.test.js: the existing result assertions gain links: 0.
~~~

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/draftLevels.test.js tests/unit/model.test.js tests/unit/mapEdit.test.js
tests/unit/store.test.js`
Expected: FAIL: `link` is `OP_INVALID`, `levels` is `FIELD_INVALID` (unknown field), `forScene` is not a function,
`createDraft()` lacks `links` and `nextLink`, the `map_edit` result lacks `links`.

- [ ] **Step 3: Commit** the four test files, message `test: failing tests for level links and run levels in the
  draft`.

### T2: map_view on core tests

Context: spec §6.1: `map_view` keeps its arguments and calls `ctx.core.viewScene` with the matching overlays and a
`draw` callback that paints the draft (runs, openings, links, ids); the `walls` overlay is core's; markup's renderer
and lattice code leave; §6.2: links are drawn in their own colour with their ids. Core's renderer is
`W/src/bridge/view/viewCore.js:195-258` (`viewScene(args, { draw })`; `draw(context2d, transform)` runs once per
render above core's overlays and below the lattice, clipped to the map; `transform` is `{ toImage(x, y) => [px, py],
region: [x, y, w, h], scale }`, `W/src/bridge/view/overlays.js:10-14`). Load skills `wiretap:wiretap-markup` and
`wiretap:wiretap-view`.

**Files:**
- Create: `tests/unit/draftLayer.test.js`
- Modify: `tests/unit/mapView.test.js` (rewrite: the old tests pin markup's own render path), `tests/unit/walls.test.js`
  (drop the `wallKind` describe; `KIND_COLORS` gains `link`)
- Recycle with `trash`, then `git add`: `tests/unit/plan.test.js`, `tests/unit/encode.test.js` (they test
  `src/view/plan.js` and `src/view/encode.js`, which I2 removes)

**Interfaces:**
- Consumes (written in I2): `mapViewHandler(args, ctx, deps = { resolve, store })` and `mapViewTool` of
  `src/tools/mapView.js`; `drawDraft(context2d, transform, draft)` of `src/view/draftLayer.js`; `KIND_COLORS` of
  `src/view/walls.js`.
- Test setup: `ctx = { core: { viewScene: vi.fn(async () => RESULT) } }` with `const RESULT = { marker: 'core' }`;
  `deps.resolve` returns a target `{ key: 'S1.L1', sceneId: 'S1', levelId: 'L1', scene, level }`; `deps.store` is a
  `createDraftStore()` holding a draft with run `r1` (wall, one `door` opening `o1`) and link `k1`. A recording fake
  2D context: `beginPath`, `moveTo`, `lineTo`, `closePath`, `stroke`, `fillRect`, `fillText`, `measureText` (returns
  `{ width: 10 }`), `save`, `restore`; each `stroke` records the current `strokeStyle`, `lineWidth`, its points and
  whether `closePath` came before it; each `fillText` records its text. `transform = { toImage: (x, y) => [x / 2 + 44,
  y / 2 + 20], region: [0, 0, 2000, 1600], scale: 0.5 }`.

- [ ] **Step 1: Write the tests**

~~~js
it('calls ctx.core.viewScene with the target ids, no core overlay, no tiles and a draw callback', async () => {
   const result = await mapViewHandler({ scene: 'S1', level: 'L1', area: 'nw' }, ctx, deps);
   expect(ctx.core.viewScene).toHaveBeenCalledTimes(1);
   const [args, options] = ctx.core.viewScene.mock.calls[0];
   expect(args).toEqual({ scene: 'S1', level: 'L1', area: 'nw', overlays: [], tiles: 'none' });
   expect(typeof options.draw).toBe('function');
   expect(result).toBe(RESULT);
});
it('the walls overlay is core\'s walls overlay, with no draw', async () => {
   // { region: [0, 0, 500, 400], overlay: 'walls' } -> args toEqual { scene: 'S1', level: 'L1',
   //   region: [0, 0, 500, 400], overlays: ['walls'], tiles: 'none' }; options toEqual {}
});
it('overlay none passes no overlay and no draw', async () => {});  // overlays [], options {}
it('the draw callback paints the stored draft of the level', async () => {
   // options.draw(fake, transform): fillText texts contain 'r1', 'o1' and 'k1'
});
it('resolves the target first: SCENE_NOT_FOUND reaches the agent and core is not called', async () => {});
it('keeps its arguments and a read-only DOM definition, registered first', () => {
   expect(Object.keys(mapViewTool.definition.inputSchema.properties)).toEqual(['scene', 'level', 'area', 'region',
      'overlay']);
   expect(mapViewTool.definition).toMatchObject({ name: 'map_view', requires: 'dom', mutates: false });
   expect(MARKUP_TOOLS[0]).toBe(mapViewTool);
});
// draftLayer.test.js
it('strokes each run in its kind colour and each opening in its kind colour', () => {
   // a stroke with strokeStyle KIND_COLORS.wall over r1's points mapped by toImage; a later stroke with
   // KIND_COLORS.door; the opening stroke is wider than the run stroke
});
it('strokes each link as a closed outline in the link colour', () => {
   // one stroke with strokeStyle KIND_COLORS.link, closed true, points toImage of k1's three points
});
it('labels every run, opening and link with its id', () => {});  // texts contain 'r1', 'o1', 'k1'
it('draws nothing for an undefined draft', () => {});  // no stroke, no fillText
// walls.test.js
it('KIND_COLORS has a link colour unlike every other kind', () => {
   expect(KIND_COLORS.link).toMatch(/^#[0-9a-f]{6}$/);
   // and it differs from each of the other eight values
});
~~~

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/mapView.test.js tests/unit/draftLayer.test.js tests/unit/walls.test.js`
Expected: FAIL: `src/view/draftLayer.js` does not resolve; `ctx.core.viewScene` is never called (the old handler
renders itself); `KIND_COLORS.link` is undefined.

- [ ] **Step 3: Commit** the test changes and the two recycled files, message `test: failing tests for map_view on
  Wiretap's core view`.

### T3: Level check and merge tolerance tests

Context: spec §6.2: `map_check` rows `link-levels` (fewer than two levels, or a level the scene does not have) and
`link-wall` (the outline crosses a committed or drafted wall); §9: `link-wall` tests the outline against walls on each
of the link's levels, committed walls plus the drafts held in memory. Spec §6.4: when drafts exist for two or more
levels, `shared` rows name pairs of runs on different levels whose points match within the merge tolerance, suggesting
a `set` of `levels` on one and a `delete` of the other, bounded like the other rows; the tolerance is a module setting
(owner, 2026-12-10), a number of grid spaces, default 0.5, measured with the scene's grid size (gridless scenes keep
one). §9: `shared` compares every draft held in memory for the scene, and names a run another draft already shares.
Load skill `wiretap:wiretap-markup`.

**Files:**
- Create: `tests/unit/levelChecks.test.js`
- Modify: `tests/unit/checks.test.js` (every `runChecks` call passes a context; the `counts` assertion at line 96
  gains the three kinds), `tests/unit/mapCheck.test.js`, `tests/unit/settings.test.js` (a test that counts
  `register` calls or reads only the window style keys)

**Interfaces:**
- Consumes (written in I3): `linkRows(draft, context)` → `{ levels, walls }` and `sharedRows(draft, context)` of
  `src/check/levelChecks.js`; `runChecks(draft, target, context)` and `ISSUE_ROWS_MAX` (40) of
  `src/check/checks.js`; `registerSettings(settings)` and `readMergeTolerance(settings)` of `src/settings.js`;
  `mapCheckHandler(args, ctx, deps = { resolve, store, readWindowStyle, readMergeTolerance })`; the row forms and
  `LevelContext` of File structure.
- Rules the tests pin (controller calls): a `link-wall` wall is a committed wall with `move !== 0` and `door === 0`,
  or a drafted `wall` or `fence` run's segments outside its `door`, `secret`, `gap` and `unknown` openings (curtain
  runs never count); a crossing is a proper one (the two segments' interiors meet; a shared end point or a touch does
  not count); a drafted run is on level X when its draft's level is X, its `levels` list holds X, or it is `'all'`;
  one row per link, level and wall or run. Two runs match for `shared` when they have the same kind and every point of
  each lies within the tolerance of the other run's line (in either point order).
- Test setup: `const context = (over) => ({ levelId: 'L1', levelIds: ['L1', 'L2'], others: [], walls: () => [],
  tolerance: 25, ...over })`; link `k1` is the square `[100, 100, 200, 100, 200, 200, 100, 200]` on `['L1', 'L2']`.

- [ ] **Step 1: Write the tests**

~~~js
it('link-levels: a link with one level, or a level the scene lacks', () => {
   // links k1 ['L1'], k2 ['L1', 'LX'], k3 ['L1', 'L2']
   expect(linkRows(draft, context()).levels).toEqual([['link-levels', 'k1'], ['link-levels', 'k2']]);
});
it('link-wall: the outline crosses a committed wall on one of its levels', () => {
   // walls: (id) => (id === 'L2' ? [{ id: 'W1', c: [150, 50, 150, 250], move: 20, door: 0 }] : [])
   expect(linkRows(draft, context({ walls })).walls).toEqual([['link-wall', 'k1', 'L2', 'W1']]);
});
it('link-wall ignores doors, walls that do not block movement and walls that only touch the outline', () => {
   // { c: [150, 50, 150, 250], move: 20, door: 1 }, { ..., move: 0, door: 0 }, { c: [250, 150, 200, 150], ... }
   // -> no rows
});
it('link-wall: drafted runs of every draft on the level, named <home>:<run>', () => {
   // the checked draft's run r1 [150, 50, 150, 250] -> ['link-wall', 'k1', 'L1', 'L1:r1'];
   // others [{ levelId: 'L2', draft: { runs: [r4 at [150, 50, 150, 250]] } }] -> ['link-wall', 'k1', 'L2', 'L2:r4'];
   // a run of the L2 draft with levels 'all' also gives a row for level L1
});
it('link-wall skips curtain runs and the door, secret, gap and unknown spans of a run', () => {});
it('shared: runs of two drafts within the tolerance, same kind', () => {
   // this draft r1 wall [0, 0, 500, 0]; L2 draft: r7 wall [0, 20, 500, 20] (20 px), r8 wall [0, 30, 500, 30]
   // (30 px), r9 fence [0, 0, 500, 0], r10 wall [500, 0, 0, 0] (reversed)
   expect(sharedRows(draft, context({ others }))).toEqual([['shared', 'r1', 'L2', 'r7'],
      ['shared', 'r1', 'L2', 'r10']]);
});
it('shared: a run another draft already shares still gets a row for the duplicate', () => {
   // r1 levels ['L1', 'L2'], L2 draft r7 in the same place -> [['shared', 'r1', 'L2', 'r7']]
});
it('shared: no rows when no other draft is held', () => {});
// checks.test.js
it('puts link and shared rows after the other rows, in the order link-levels, link-wall, shared', () => {});
it('keeps the 40-row cap and counts every row of the new kinds', () => {
   // 45 shared rows: issues length 40, counts.shared 45, more true
});
// the existing counts test: counts toEqual the six kinds at 0 plus 'link-levels': 0, 'link-wall': 0, shared: 0
// mapCheck.test.js
it('refuses with DRAFT_EMPTY only when the draft holds no run and no link', async () => {});  // links only: no throw
it('passes the other drafts of the scene, the scene level ids and the tolerance in scene px', async () => {
   // target gridSize 50, scene levels L1 and L2; deps.readMergeTolerance returns 0.5; the store holds S1.L1 (the
   // checked draft, run r1 [0, 0, 500, 0]), S1.L2 (r7 [0, 20, 500, 20]) and S2.L1; the result's issues contain
   // ['shared', 'r1', 'L2', 'r7'] (20 px is inside 0.5 x 50 = 25 px); with readMergeTolerance 0.3 (15 px) it does not
});
// settings.test.js
it('registerSettings registers the world merge tolerance setting', () => {
   // a register call ('wiretap-markup', 'mergeTolerance', expect.objectContaining({ scope: 'world', config: true,
   //   restricted: true, type: Number, default: 0.5, range: { min: 0, max: 5, step: 0.05 },
   //   name: 'WIRETAP_MARKUP.Settings.MergeTolerance.Name', hint: 'WIRETAP_MARKUP.Settings.MergeTolerance.Hint' }))
});
it('readMergeTolerance returns a stored number from 0 to 5 and 0.5 for anything else', () => {
   // 0.25 -> 0.25, 0 -> 0, 5 -> 5; 6, -1, NaN, '1', undefined -> 0.5
});
it('every language key the merge tolerance setting names exists in lang/en.json', () => {});
~~~

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/levelChecks.test.js tests/unit/checks.test.js tests/unit/mapCheck.test.js
tests/unit/settings.test.js`
Expected: FAIL: `src/check/levelChecks.js` does not resolve; `readMergeTolerance` is not exported; the `counts` lack
the three kinds; a links-only draft is `DRAFT_EMPTY`. The existing window style tests still pass (kept behaviour).

- [ ] **Step 3: Commit**, message `test: failing tests for link and shared-wall checks and the merge tolerance`.

### T4: Commit tests (shared walls, regions, replacement rules)

Context: spec §6.2: `map_commit` creates one region per link: shape the polygon, `levels` the link's levels, one
behaviour of type `changeLevel` with `movementActions` `walk` for stairs and `climb` for ladders, flags marking it as
the tool's; a re-commit deletes the tool's own regions and creates the new ones (delete asks under `mapDeletes`, as
for walls); regions the GM made are never touched. §6.3: one wall per piece with `levels` from the run; hand-made
shared walls are never deleted. §9: only a commit of the home level's draft creates, replaces or removes a run or link;
the flag records the home level and the run or link id; `all` is Foundry's every-level form (no levels set) with the
tool's flag, and the flag, not the levels, tells the tool's walls from hand-made ones. Foundry sources: Region fields
`FV/common/documents/region.mjs:48-90` (`shapes`, `levels`, `behaviors`, `flags`), polygon shape
`FV/common/data/data.mjs:474-497` (`type: 'polygon'`, `points`, `hole`), the behaviour's `movementActions`
`FV/client/data/region-behaviors/change-level.mjs:25-34` (a region with no levels reaches every level, lines 233-246),
wall `levels` `FV/common/documents/wall.mjs:57`. Load skills `wiretap:wiretap-markup` (read `SK/references/commit.md`)
and `wiretap:wiretap-write-approval`.

**Files:**
- Create: `tests/unit/regionData.test.js`
- Modify: `tests/unit/commit.test.js` (the `makeWall` helper's own flag becomes `{ home: <first level>, run: 'r0' }`;
  the fake scene gains `regions: []`; `makeDraft` gains `links: []` and `nextLink: 1`), `tests/unit/wallData.test.js`
  (flag assertions at lines 74-86, 141-143, 355-356 gain `home` where the call passes `home`),
  `tests/unit/autoPlan.test.js` (one kept-behaviour test)

**Interfaces:**
- Consumes (written in I4): `runsToWallData(runs, options)` with `options.home`, `wallLevels(run, levelId)`;
  `linksToRegionData(links, { levelId })`, `LINK_ACTIONS`; `levelWalls`, `levelRegions`, `commitDraft`,
  `COMMIT_CHUNK` (500); `mapCommitHandler(args, ctx, deps)` (File structure).
- Values the tests pin (controller calls): region `name` `'Stairs <id>'` or `'Ladder <id>'`; region data holds only
  `name`, `shapes`, `levels`, `behaviors` and `flags` (Foundry fills the rest); progress lines `'create <n>/<total>'`
  for walls, `'create regions <n>/<total>'` for regions, `'delete <n>/<total>'` over the one delete list; the default
  delete reason is `'Replace <w> walls map_commit wrote earlier on <scene>, level <level>.'` when no region is
  replaced and `'Replace <w> walls and <r> level links map_commit wrote earlier on <scene>, level <level>.'` when one
  is (the `removeOtherWalls` wording keeps its "and remove <n> other walls" part).

- [ ] **Step 1: Write the tests**

~~~js
// regionData.test.js
it('builds one region per link: name, polygon shape, levels, one changeLevel behaviour, flag', () => {
   expect(linksToRegionData([{ id: 'k1', points: [0, 0, 100, 0, 100, 100], levels: ['L1', 'L2'], kind: 'stairs' }],
      { levelId: 'L1' })).toEqual([{ name: 'Stairs k1',
      shapes: [{ type: 'polygon', points: [0, 0, 100, 0, 100, 100], hole: false }], levels: ['L1', 'L2'],
      behaviors: [{ type: 'changeLevel', system: { movementActions: ['walk'] } }],
      flags: { 'wiretap-markup': { home: 'L1', link: 'k1' } } }]);
});
it('a ladder climbs', () => {});  // kind 'ladder' -> name 'Ladder k2', movementActions ['climb']
it('LINK_ACTIONS maps stairs to walk and ladder to climb', () => {});
// wallData.test.js
it('map_commit walls carry the home level in the flag', () => {
   // options { levelId: 'L1', home: 'L1', ... }: plain pieces { home: 'L1', run: 'r1' }, opening pieces
   // { home: 'L1', run: 'r1', opening: 'o1' }
});
it('a run with no levels writes walls on its home level only', () => {});  // every wall levels ['L1']
it('a run with a level list writes one wall per piece with those levels', () => {
   // a one-segment run with levels ['L1', 'L2'] -> exactly one wall, levels ['L1', 'L2']
});
it('a run marked all writes walls with no level set', () => {});  // levels []
it('auto walls data has no home: source auto, then run', () => {});  // kept behaviour
it('wallLevels gives [] for all, the list, or the home level', () => {});
// commit.test.js, levelWalls and levelRegions
it('own walls are the walls whose flag home is the level, whatever their levels', () => {
   // home L1 levels ['L1'], home L1 levels ['L1', 'L2'], home L1 levels [] -> all three own
});
it('a tool wall with another home or no home is neither own nor counted as hand-made', () => {
   // flag { home: 'L2', run: 'r0' } levels ['L1', 'L2']; flag { run: 'r0' } levels ['L1'] -> in none of own,
   // other, everyLevel
});
it('own regions are the regions whose flag home is the level', () => {
   // regions: { flags: { 'wiretap-markup': { home: 'L1', link: 'k1' } } } own; no flag (hand-made), and
   // home 'L2' -> left out
});
// commit.test.js, commitDraft
it('creates walls, then one region per link, then deletes own walls and own regions in one delete list',
   async () => {
   // scene: own wall a (home L1), own region R1 (home L1); draft: one run, one link (levels ['L1', 'L2'])
   expect(core.calls.map((c) => c.type)).toEqual(['create', 'create', 'delete']);
   expect(core.calls[1].input).toMatchObject({ documentName: 'Region', parentUuid: 'Scene.S1' });
   expect(core.calls[2].input.uuids).toEqual(['Scene.S1.Wall.a', 'Scene.S1.Region.R1']);
   expect(core.calls[2].input.reason)
      .toBe('Replace 1 walls and 1 level links map_commit wrote earlier on Test Scene, level Ground.');
   expect(result).toMatchObject({ created: 1, deleted: 1, regionsCreated: 1, regionsDeleted: 1, keptModule: 0,
      keptRegions: 0 });
   expect(result.progress).toEqual(['create 1/1', 'create regions 1/1', 'delete 2/2']);
});
it('a commit of another level leaves a shared wall and the regions of another home alone and uncounted',
   async () => {
   // 21 walls with flag home 'L2', levels ['L1', 'L2'], and a region home 'L2': commit L1 without userAsked
   // succeeds (no OTHER_WALLS_ASK) and makes no delete call
});
it('never deletes a hand-made shared wall or a hand-made region, even with removeOtherWalls', async () => {
   // hand-made walls levels ['L1', 'L2'] and [], a region with no flag -> none of their uuids is in a delete call
});
it('a draft with links and no runs commits; a draft with neither is DRAFT_EMPTY', async () => {});
it('a link with fewer than two levels or a level the scene lacks refuses LINK_LEVELS_INVALID before any write',
   async () => {
   // link levels ['L1'] and link levels ['L1', 'LX'] (scene levels L1, L2, L3): rejects /^LINK_LEVELS_INVALID/;
   // core.calls is []
});
it('a run whose levels name a level the scene lacks refuses LEVELS_INVALID before any write', async () => {});
it('a region create failure is COMMIT_FAILED and deletes nothing', async () => {});  // failCreateAt: 1
it('a refused delete keeps old walls and regions and reports deleteError, keptModule and keptRegions',
   async () => {
   // failDelete: result { deleted: 0, regionsDeleted: 0, keptModule: 1, keptRegions: 1 }, deleteError matches
   // /^APPROVAL_DENIED: /, note is set; both creates happened
});
it('map_commit passes the home level, so every created wall flag has home', async () => {});
// autoPlan.test.js (kept behaviour: passes before phase 2)
it('earlierAutoWalls never lists a map_commit wall, shared or not', () => {
   // flags { home: 'L1', run: 'r1' } with levels ['L1', 'L2'] and with levels [] -> not listed
});
~~~

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/regionData.test.js tests/unit/wallData.test.js tests/unit/commit.test.js
tests/unit/autoPlan.test.js`
Expected: FAIL: `src/commit/regionData.js` does not resolve; walls lack `home` and keep `levels: [levelId]` for a
shared run; no region create; `levelRegions` is not exported. The autoPlan test passes (kept behaviour).

- [ ] **Step 3: Commit**, message `test: failing tests for shared walls, level-link regions and the home-level rule`.

### T5: Guide skill tests

Context: spec §6.5: the guide skill gives the order of work across levels (draft each level, run `map_check`, merge
shared walls, add links, commit), the link op and the shared-wall rules; §6.4: it names the merge tolerance setting.
Load skill `wiretap:wiretap-markup`.

**Files:**
- Modify: `tests/unit/guideSkill.test.js`

**Interfaces:**
- Consumes (written in I5): `skills/wiretap-markup/SKILL.md` and `reference.md`. The setting's display name is
  `Merge tolerance` (I3 writes it in `lang/en.json`).

- [ ] **Step 1: Write the tests**

~~~js
// OPS gains 'link'; ROW_KINDS gains 'link-levels', 'link-wall', 'shared' (the existing tests then check them)
it('names the link kinds, the levels field and the merge tolerance setting', () => {
   for (const text of ['`stairs`', '`ladder`', '`levels`', '["all"]', 'Merge tolerance']) {
      expect(SKILL).toContain(text);
   }
});
it('gives the order of work across levels', () => {
   // the text from '## Several levels' to the next '\n## ' holds 'map_edit', 'map_check', '`shared`', '`link`' and
   // 'map_commit', each first found after the one before
});
it('states the home-level rule and the change-level regions', () => {
   expect(SKILL).toMatch(/home level/);
   for (const text of ['changeLevel', '`walk`', '`climb`']) {
      expect(REFERENCE).toContain(text);
   }
});
~~~

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/guideSkill.test.js`
Expected: FAIL on the new texts and on `link` and the three row kinds missing; the body-length and frontmatter tests
still pass.

- [ ] **Step 3: Commit**, message `test: failing tests for the multi-level guide skill`.

### T6: e2e: two-level scene, links, shared walls, replacement and the core view

Context: spec §7 e2e (written in phase 1, run after phase 2): "a two-level test scene with a background per level;
stairs committed as a region with the change-level behaviour; a shared wall committed once with both levels;
re-commit replaces only the tool's own; `map_view` returns a picture through core". Written now, run red in T7 and
green in I6. Load skills `wiretap:wiretap-markup` (its Tests section names every e2e helper) and
`wiretap:wiretap-write-approval`.

**Files:**
- Create: `tests/e2e/multilevel.spec.js`
- Modify: `tests/e2e/scenes.js` (`createTestScene`: `active: false` in the create data; option
  `backgroundOnEveryLevel` (boolean, default false) gives every extra level the same background; the result gains
  `levelIds`, every level id in order), `tests/e2e/walls.js` (add `readRegions(page, sceneId)` and
  `createHandMadeRegion(page, sceneId, levels)`), `tests/e2e/tools.spec.js` (the `map_view` test at lines 70-123:
  `overlay: 'draft'` and `shown: 1` become `overlays: []`; the region and image assertions stay),
  `tests/e2e/commit.spec.js` (any flag assertion on a `map_commit` wall gains `home`: the level id the commit wrote)

**Interfaces:**
- Produces: `readRegions(page, sceneId)` → `[{ id, name, levels: string[] (sorted), shapes: object[], behaviors:
  [{ type, movementActions: string[] }], flag: object | undefined }]` (the `flags['wiretap-markup']` value);
  `createHandMadeRegion(page, sceneId, levels)` → `Promise<string>` the region id (a rectangle region named
  `Wiretap Markup E2E Hand Region` with no module flag and no behaviour).
- Consumes: `createTestScene`, `deleteRecordedScenes`, `E2E_SCENE_PREFIX` (`tests/e2e/scenes.js`);
  `createHandMadeWalls(page, sceneId, count, levels)`, `readWalls(page, sceneId)`, `setMapDeletes(page, value)`
  (`tests/e2e/walls.js`); `login`; `connectMcp`, `callTool`, `pngSize` (`tests/e2e/mcp.js`); `recordWorldState`,
  `restoreWorldState`, `enableModules`, `setSetting`, `useAgentEndpoint` (`tests/e2e/worldState.js`); the `beforeEach`
  and `afterEach` of `tests/e2e/tools.spec.js` (copy their shape: login, restore then record the world state, enable
  the modules, allow `wiretap-markup`, agent endpoint, connect, wait for `wiretap-markup__map_edit` to be listed).
- Scene for every test: `createTestScene(page, { name: E2E_SCENE_PREFIX + '<label>', extraLevels: 1,
  backgroundOnEveryLevel: true })` (gridless, grid size 50, 1000 x 800, padding 0.25); `ground` and `upper` are its
  two `levelIds`; `sx`, `sy` its `sceneX`, `sceneY`. Not viewed on the canvas.

- [ ] **Step 1: Write the tests**

~~~js
test('stairs and a ladder commit as change-level regions on both levels', async ({ page }) => {
   // map_edit { scene, level: ground, ops: [{ op: 'add', points: [sx + 100, sy + 100, sx + 900, sy + 100] },
   //   { op: 'link', points: [sx + 200, sy + 300, sx + 300, sy + 300, sx + 300, sy + 400, sx + 200, sy + 400],
   //     levels: [ground, upper] },
   //   { op: 'link', points: [sx + 500, sy + 300, sx + 550, sy + 300, sx + 550, sy + 350], levels: [ground, upper],
   //     kind: 'ladder' }] } -> json.created ['r1', 'k1', 'k2']
   // map_commit { scene, level: ground } -> json toMatchObject { created: 1, regionsCreated: 2 }
   // readRegions: two regions; k1: flag { home: ground, link: 'k1' }, levels [ground, upper] sorted,
   //   shapes[0] { type: 'polygon', points: the link's points }, behaviors [{ type: 'changeLevel',
   //   movementActions: ['walk'] }]; k2: movementActions ['climb']
});
test('a run marked for both levels is committed once with both levels', async ({ page }) => {
   // ops: add r1 [sx + 100, sy + 100, sx + 900, sy + 100]; set r1 levels [ground, upper];
   //   add r2 [sx + 100, sy + 700, sx + 900, sy + 700]; set r2 levels ['all']
   // map_commit ground; readWalls: exactly one wall whose flag run is 'r1', levels [ground, upper], flag home ground;
   //   exactly one wall whose flag run is 'r2', levels [], flag home ground
});
test('a re-commit replaces only the tool\'s own walls and regions', async ({ page }) => {
   // setMapDeletes(page, 'allow'); createHandMadeWalls(page, scene.id, 1, [ground, upper]);
   // createHandMadeRegion(page, scene.id, [ground, upper])
   // upper draft: add a run, link [upper, ground]; map_commit upper
   // ground draft: add a run, set its levels [ground, upper], link [ground, upper]; map_commit ground
   // record the ids of every wall and region; map_edit ground: move point 0 of r1 by 10 px; map_commit ground
   // -> json toMatchObject { deleted: 1, regionsDeleted: 1 }; the ground-home wall and region ids are new; the
   //   upper-home wall and region, the hand-made wall and the hand-made region keep their ids
});
test('map_view draws the draft through core and returns one PNG', async ({ page }) => {
   // map_edit ground: add a run and a link; map_view { scene, level: ground } -> images length 1, mimeType
   //   'image/png', longest side <= 1280 (pngSize); json toMatchObject { scene: scene.id, level: ground,
   //   overlays: [], region: [sx, sy, 1000, 800] }
   // map_commit ground; map_view { scene, level: ground, overlay: 'walls' } -> json.overlays ['walls'] and
   //   json.legend.w1 is the id of a wall readWalls returns
});
~~~

- [ ] **Step 2: Check the specs compile without running Foundry**

Run: `npx playwright test --list`
Expected: every spec listed, the four new tests among them, no error.

- [ ] **Step 3: Commit**, message `test: failing e2e tests for level links, shared walls and the core map view`.

### T7: Red run of the e2e suite

Context: the owner asked that every failing test be shown to fail before the work starts. The e2e specs need the live
Foundry server, a one-at-a-time resource, so they run once here. Load skill `wiretap:wiretap-markup`.

**Files:** none changed. Output saved to `debug/dumps/m2-e2e-red-run.txt` (never committed).

- [ ] **Step 1: Check the shared resources are free**

Run (PowerShell): `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State Listen`
Expected: nothing returned, and no other e2e run (this project's, Wiretap's or titan's) active. Otherwise wait; do not
stop another run's processes.

- [ ] **Step 2: Run the suite**

Run: `npx playwright test --reporter=list` (output to `debug/dumps/m2-e2e-red-run.txt`)
Expected: the four `multilevel.spec.js` tests FAIL (`link` is `OP_INVALID`, `levels` is `FIELD_INVALID`, the
`map_view` result has no `overlays`); the `tools.spec.js` `map_view` test FAILS on `overlays`; a `commit.spec.js` flag
assertion T6 changed FAILS on `home`; every other test passes. The global teardown leaves no prefixed scene. Any other
failure (login, scene creation, a helper error) is a test defect: report it and stop this lane.

- [ ] **Step 3: Check the build output**: the global setup makes production builds of both repositories. Run
  `npm run check:release` here and in `W` — Expected: both pass.
- [ ] **Step 4: Report** each failing test with its failure line.

---

# Phase 2: the work

Every phase-2 task turns named phase-1 tests green and does not edit any test file. If a named test looks wrong, stop
the lane and report which test, what it asserts and why. Each task ends with its named tests passing, `npm test`
otherwise unchanged (no test that passed before the task fails after it, except the phase-1 tests other tasks own),
`npx eslint <the files it wrote>` clean, and a commit.

### I1: Draft model: levels and links

Context: spec §6.2 (link shape and ops), §6.3 (run `levels` changed by `set`), §9 (home level; a run's levels hold
it; `all`). Load skill `wiretap:wiretap-markup`.

**Files:**
- Create: `src/draft/opInput.js` (the op-reading helpers `model.js` keeps private today, shared with `links.js`),
  `src/draft/links.js`
- Modify: `src/draft/model.js`, `src/draft/store.js`, `src/tools/mapEdit.js`
- Turns green: `tests/unit/draftLevels.test.js`, `model.test.js`, `mapEdit.test.js`, `store.test.js`; keeps
  `definitionSize.test.js` green.

**Interfaces:**
- Produces (File structure): `Link`, `Draft` with `links` and `nextLink`, `EditBounds` with `levelId` and `levelIds`,
  `createDraft()`, `LINK_KINDS`, `createDraftStore().forScene(sceneId)`, the `map_edit` result `{ applied, created,
  runs, openings, links }`.
- `src/draft/opInput.js` exports `fail(code, text)`, `isNumber(value)`, `readPoints(points, minLength, bounds,
  exact)`, `readIndex(at, min, max)` (moved unchanged from `model.js:84-205`) and `readLevelList(levels)` → `string[]`
  (`LEVELS_INVALID` unless an array of distinct, non-empty strings).

- [ ] **Step 1: The draft and the link ops.** `createDraft()` returns `{ runs: [], links: [], nextRun: 1,
  nextOpening: 1, nextLink: 1 }`. `OP_FIELDS` gains `levels`. Op `link`: `points` an even count of at least 6 numbers
  inside the canvas (`POINTS_INVALID`, `POINT_OUTSIDE`, rounded as runs are), `levels` through `readLevelList` (any
  ids: `map_check` judges them), `kind` `stairs` (default) or `ladder` (`KIND_INVALID`), id `k<nextLink>`. `delete`,
  `move`, `insert` and `set` find a link by id after runs and openings: `move` index 0 to count - 1, `insert` 0 to
  count (`INDEX_INVALID`), `points` exactly 2 numbers; `set` takes `kind` and `levels` only (`FIELD_INVALID` for any
  other field or for neither). `split`, `join` and `opening` keep refusing a link id with `ID_UNKNOWN` (they look up
  runs only).
- [ ] **Step 2: Run levels.** One reader for `add` and `set`: `['all']` is stored as `'all'`; otherwise
  `readLevelList`, then every id is in `bounds.levelIds` and the list holds `bounds.levelId`, else `LEVELS_INVALID`
  (`[]` and `['all', <id>]` included); a list of the home level alone is stored as no `levels` key. `set` on a run takes
  `kind` and `levels` (`FIELD_INVALID` for any other field or for neither). `split` gives both halves the run's
  `levels`; `join` keeps the `levels` of the run named by `id`.
- [ ] **Step 3: Store and tool.** `forScene(sceneId)` returns `{ levelId, draft }` for each key `<sceneId>.<levelId>`
  in insertion order. `mapEditHandler` passes `levelId: target.levelId` and `levelIds` (the ids of
  `target.scene.levels`) in the bounds and returns `links: result.draft.links.length`. The `ops` item schema gains
  `levels: { type: 'array', items: { type: 'string' } }` (Wiretap's schema subset allows one type per node,
  `W/shared/schemaValidate.js:673`, hence `['all']`); description `'Edit the markup draft by id. Ops apply in order,
  all or none.'` (the listed definition stays within 800 B: `definitionSize.test.js`).
- [ ] **Step 4: Verify** — Run: `npx vitest run tests/unit/draftLevels.test.js tests/unit/model.test.js
  tests/unit/mapEdit.test.js tests/unit/store.test.js tests/unit/definitionSize.test.js` — Expected: PASS. Run:
  `npx eslint src/draft src/tools/mapEdit.js` — Expected: no output.
- [ ] **Step 5: Commit**, message `feat: level links and run levels in the markup draft`.

### I2: map_view on Wiretap's core view

Context: spec §6.1 and §6.2 (links drawn in their own colour with their ids). Core's `viewScene` is
`W/src/bridge/view/viewCore.js:195-258`; its `draw(context2d, transform)` hook and `transform` are described in T2.
Load skills `wiretap:wiretap-markup`, `wiretap:wiretap-view`, `wiretap:wiretap-plugin-api`.

**Files:**
- Create: `src/view/draftLayer.js`
- Modify: `src/tools/mapView.js`, `src/view/walls.js`, `src/scene/target.js` (gains the `Region` typedef
  `{ x, y, width, height }` that `src/view/plan.js` held), and the JSDoc type paths `import('~/view/plan.js').Region` in
  `src/auto/autoWalls.js:99`, `src/auto/detectWalls.js:65,111,113,146,163`, `src/auto/autoPlan.js:34,45,62` (comments
  only)
- Recycle with `trash`, then `git add`: `src/view/render.js`, `src/view/plan.js`, `src/view/encode.js`
- Turns green: `tests/unit/mapView.test.js`, `draftLayer.test.js`, `walls.test.js`.

**Interfaces:**
- Consumes: `Draft` and `Link` (File structure); `ctx.core.viewScene(args, { draw })`.
- Produces: `drawDraft(context2d, transform, draft)`; `KIND_COLORS.link` `'#ff8c00'`; `mapViewHandler(args, ctx,
  deps = { resolve: resolveTarget, store: draftStore })` returning what `ctx.core.viewScene` returns, unchanged.

- [ ] **Step 1: `drawDraft`.** Runs in `KIND_COLORS[run.kind]` at line width 3, each opening over its span
  (`slicePolyline`) in `KIND_COLORS[opening.kind]` at line width 5, each link as a closed outline (`closePath`) in
  `KIND_COLORS.link` at line width 3; then a label (white box, black bold 11 px text, as `render.js:67-77` draws them)
  with each run id at its middle, each opening id at its middle and each link id at the mean of its points. Every
  point goes through `transform.toImage`. An undefined draft draws nothing.
- [ ] **Step 2: `mapViewHandler`.** Resolve the target with markup's `resolveTarget` (for the draft key), then call
  `ctx.core.viewScene` once with `{ scene: target.sceneId, level: target.levelId, ...area/region when given,
  overlays, tiles: 'none' }` (no key with an undefined value): `overlays` `['walls']` for `overlay: 'walls'`, else
  `[]`; options `{ draw: (context2d, transform) => drawDraft(context2d, transform, <the stored draft>) }` for the
  `draft` overlay (the default), else `{}`. The definition keeps its `inputSchema`, `requires: 'dom'` and `mutates:
  false`; its description names Wiretap's `view_scene` in at most 160 characters.
- [ ] **Step 3: `walls.js`** keeps `KIND_COLORS` (plus `link`) and `wallsOnLevel`; `wallKind` goes. Recycle the three
  files; fix the JSDoc paths. Run `rg -n "view/(plan|render|encode)" src tests` — Expected: no output.
- [ ] **Step 4: Verify** — Run: `npx vitest run tests/unit/mapView.test.js tests/unit/draftLayer.test.js
  tests/unit/walls.test.js` — Expected: PASS. Run: `npm run build` then `npm run check:build` — Expected: both pass.
  Run: `npx eslint src/view src/tools/mapView.js src/scene src/auto` — Expected: no output.
- [ ] **Step 5: Commit**, message `feat: map_view draws the draft through Wiretap's core view`.

### I3: Merge tolerance setting and the level checks

Context: spec §6.2 (`link-levels`, `link-wall`), §6.4 (`shared` rows, the setting: owner 2026-12-10), §9 (checks
across levels). Load skill `wiretap:wiretap-markup` (its "Check rules" and "Setting" sections).

**Files:**
- Create: `src/check/levelChecks.js`
- Modify: `src/constants.js`, `src/settings.js`, `lang/en.json`, `src/check/checks.js`, `src/tools/mapCheck.js`
- Waits on: I1 (`forScene`, `Draft.links`)
- Turns green: `tests/unit/levelChecks.test.js`, `checks.test.js`, `mapCheck.test.js`, `settings.test.js`.

**Interfaces:**
- Consumes: `createDraftStore().forScene`, `Draft`, `Link` (I1); `wallsOnLevel(scene, levelId)` of
  `src/view/walls.js`; `projectOnPolyline` and `slicePolyline` of `src/draft/geometry.js`.
- Produces: `SETTING_MERGE_TOLERANCE`, `MERGE_TOLERANCE_DEFAULT`, `MERGE_TOLERANCE_MAX`, `readMergeTolerance`,
  `LevelContext`, `linkRows`, `sharedRows`, `runChecks(draft, target, context)` (File structure).

- [ ] **Step 1: The setting.** `registerSettings` also registers `('wiretap-markup', 'mergeTolerance')`: `scope:
  'world'`, `config: true`, `restricted: true`, `type: Number`, `default: 0.5`, `range: { min: 0, max: 5, step: 0.05 }`,
  `name` and `hint` keys `WIRETAP_MARKUP.Settings.MergeTolerance.Name` / `.Hint`. `lang/en.json`: Name `"Merge
  tolerance"`; Hint (builder's words) says it is in grid spaces and is how close runs on two levels must be for
  `map_check` to suggest one shared wall. `readMergeTolerance` returns the stored value when it is a finite number from
  0 to 5, else 0.5.
- [ ] **Step 2: `levelChecks.js`.** The row rules of T3's Interfaces: `linkRows` gives `link-levels` rows (fewer than
  two levels, or an id not in `context.levelIds`) and `link-wall` rows (each outline edge, the closing edge included,
  against the committed walls `context.walls(levelId)` and the drafted runs on each of the link's levels known to the
  scene); `sharedRows` pairs each run of the checked draft with each run of each draft in `context.others`. The
  segment test is the standard orientation test for two segments (cite it as such; the interiors must cross).
- [ ] **Step 3: `checks.js` and `mapCheck.js`.** `ROW_KINDS` gains `link-levels`, `link-wall`, `shared` after
  `inside`; `runChecks(draft, target, context)` appends their rows; the 40-row cap and `counts` cover them.
  `mapCheckHandler` refuses `DRAFT_EMPTY` only when the draft holds no run and no link, and builds the context:
  `levelId: target.levelId`, `levelIds` from `target.scene.levels`, `others` = `store.forScene(target.sceneId)`
  without the checked level, `walls: (id) => wallsOnLevel(target.scene, id)`, `tolerance: readMergeTolerance() *
  target.gridSize`. Its deps gain `readMergeTolerance`. The description may name links and shared walls (at most 160
  characters, listed definition within 800 B).
- [ ] **Step 4: Verify** — Run: `npx vitest run tests/unit/levelChecks.test.js tests/unit/checks.test.js
  tests/unit/mapCheck.test.js tests/unit/settings.test.js tests/unit/definitionSize.test.js` — Expected: PASS. Run:
  `npx eslint src/check src/settings.js src/constants.js src/tools/mapCheck.js` — Expected: no output.
- [ ] **Step 5: Commit**, message `feat: map_check reports level links and shared walls; merge tolerance setting`.

### I4: Commit: shared walls, link regions and the home-level rule

Context: spec §3 (hand-made walls never deleted without `removeOtherWalls`; deletes ask under `mapDeletes`), §6.2,
§6.3, §9 and the Foundry sources named in T4. This task sits on the safety boundary: it is buddy-checked with T4.
Load skills `wiretap:wiretap-markup` (read `SK/references/commit.md`) and `wiretap:wiretap-write-approval`.

**Files:**
- Create: `src/commit/regionData.js`
- Modify: `src/commit/wallData.js`, `src/commit/commit.js`, `src/tools/mapCommit.js`
- Turns green: `tests/unit/regionData.test.js`, `wallData.test.js`, `commit.test.js`; keeps `autoPlan.test.js` and
  `autoWalls.test.js` green.

**Interfaces:**
- Consumes: `Draft`, `Link` (I1; read as plain data); `wallsOnLevel`; `ctx.core.createDocuments({ documentName,
  parentUuid, data })` and `ctx.core.deleteDocuments({ uuids, reason })` (one delete call may mix walls and regions:
  Wiretap groups them by parent and class, `W/src/bridge/scripts/writes.js:1407-1440`).
- Produces: `WallOptions.home`, `wallLevels`, `LINK_ACTIONS`, `linksToRegionData`, `levelWalls`, `levelRegions`,
  `commitDraft` and its result (File structure); the values T4 pins.

- [ ] **Step 1: Wall and region data.** `makeWall` writes `levels: wallLevels(run, options.levelId)`; the flag is
  `{ source?, home?, run, opening? }` with `home` only when `options.home` is given. `linksToRegionData` builds T4's
  region data (name `Stairs <id>` / `Ladder <id>`, one polygon shape `hole: false`, the link's `levels`, one behaviour
  `{ type: 'changeLevel', system: { movementActions: [LINK_ACTIONS[kind]] } }`, flag `{ home: levelId, link: id }`).
- [ ] **Step 2: Ownership.** `levelWalls(scene, levelId)`: `own` is every wall of the scene whose module flag has no
  `source` and `home === levelId`; `other` and `everyLevel` keep today's rules over `wallsOnLevel` but leave out every
  wall carrying the module flag without `source: 'auto'` (another home, or no home); auto walls stay hand-made.
  `levelRegions(scene, levelId)`: every region of the scene whose module flag has `home === levelId`.
- [ ] **Step 3: `commitDraft` order.** (1) `DRAFT_EMPTY` when no run and no link; (2) `OPENING_UNCLASSIFIED`, then
  `WINDOW_STYLE_NEEDED` (unchanged); (3) `LEVELS_INVALID` when a run's list names a level the scene lacks;
  (4) `LINK_LEVELS_INVALID` when a link has fewer than two levels or a level the scene lacks (each naming up to 10
  ids); (5) `OTHER_WALLS_ASK` (unchanged count); (6) create the walls in chunks of 500 with `home: target.levelId`;
  (7) create the regions in chunks of 500 (`documentName: 'Region'`; a failure is `COMMIT_FAILED` naming the walls and
  regions created); (8) one delete list: own walls, then the `other` walls when `removeOtherWalls`, then own regions,
  in chunks of 500 through `ctx.core.deleteDocuments`; a failure is caught into `deleteError` and `note` as today.
  Result `{ created, deleted, keptModule, keptOther, regionsCreated, regionsDeleted, keptRegions, progress }` plus
  `deleteError`, `note`; progress lines and the default reason as T4 pins them.
- [ ] **Step 4: `mapCommit.js`.** The description names regions in at most 160 characters (for example "Write the
  draft as walls and stair regions, replacing what map_commit wrote from this level. Hand-made and auto walls stay
  unless removeOtherWalls.").
- [ ] **Step 5: Verify** — Run: `npx vitest run tests/unit/regionData.test.js tests/unit/wallData.test.js
  tests/unit/commit.test.js tests/unit/autoPlan.test.js tests/unit/autoWalls.test.js
  tests/unit/definitionSize.test.js` — Expected: PASS. Run: `npx eslint src/commit src/tools/mapCommit.js` —
  Expected: no output.
- [ ] **Step 6: Commit**, message `feat: map_commit writes shared walls and level-link regions it owns by home level`.

### I5: The guide skill

Context: spec §6.5 (order of work across levels, the link op, the shared-wall rules) and §6.4 (the guide names the
merge tolerance setting). The skill is what agents read before using the tools, so every name, code and value in it
matches `src/` and `lang/en.json`. Load skill `wiretap:wiretap-markup`.

**Files:**
- Modify: `skills/wiretap-markup/SKILL.md`, `skills/wiretap-markup/reference.md`
- Waits on: I1, I2, I3, I4
- Turns green: `tests/unit/guideSkill.test.js`.

- [ ] **Step 1: `SKILL.md`.** A section `## Several levels`: draft each level with `map_edit` (one draft per level,
  its home level), run `map_check` on each, act on `shared` rows (keep one run, `set` its `levels`, `delete` the other
  from the other level's draft), add stairs and ladders with `link`, then `map_commit` each level. The shared-wall
  rules: `levels` on `add` or `set` is a list holding the home level, or `["all"]`; a shared run lives in its home
  level's draft and only that level's commit writes, replaces or removes it; hand-made walls and regions are never
  deleted; committing a duplicate run makes a second wall. Name the `Merge tolerance` setting (grid spaces, default
  0.5, set by the GM). `map_view`: the image comes from Wiretap's core view and its text is core's (`overlays`,
  `legend`). The op list gains `link` with `stairs` and `ladder`. Body at most 120 lines (move detail to
  `reference.md`).
- [ ] **Step 2: `reference.md`.** The `link` op and `levels` on `add` and `set` with their codes; the check rows
  `["link-levels", id]`, `["link-wall", id, level, ref]`, `["shared", run, level, otherRun]`; the region each link
  becomes (`changeLevel`, `movementActions` `walk` for `stairs` and `climb` for `ladder`, the link's levels); the flags
  `flags['wiretap-markup']` `{ home, run, opening }` on walls and `{ home, link }` on regions; the result fields of
  `map_commit` and the codes `LEVELS_INVALID` and `LINK_LEVELS_INVALID`.
- [ ] **Step 3: Verify** — Run: `npx vitest run tests/unit/guideSkill.test.js tests/unit/lineWidth.test.js` —
  Expected: PASS.
- [ ] **Step 4: Commit**, message `docs: guide skill for level links and shared walls`.

### I6: Every test together

Context: the owner: "first build the failing tests, make sure they all fail, do all the work, then test them all";
spec §7 acceptance: "unit, build check and e2e green; Wiretap's suite green with markup installed". This task changes
no source file. Load skill `wiretap:wiretap-markup`.

**Files:** none changed; output in `debug/dumps/m2-unit.txt`, `debug/dumps/m2-e2e.txt`, `debug/dumps/m2-wiretap.txt`
(never committed).

- [ ] **Step 1:** Run `npm test` — Expected: 0 failed; record files and tests. Run `npm run eslint` — Expected: exit 0.
- [ ] **Step 2:** Run `npm run build`, then `npm run check:release` — Expected: both pass.
- [ ] **Step 3:** Check the shared resources are free (T7, Step 1).
- [ ] **Step 4:** Run `npx playwright test --reporter=list` — Expected: every test passes, the four `multilevel.spec.js`
  tests included; the global teardown leaves no prefixed scene; the world state is restored.
- [ ] **Step 5:** In `W`, run `npm test` — Expected: 0 failed. Run `npm run check:release` in `W` and here — Expected:
  both pass.
- [ ] **Step 6: Report** the counts. Any failure in Steps 1 to 5 stops everything.

### I7: Documentation, skills and graph

Context: project rule: a plan is complete only when the tracking files and every touched skill describe the current
state; spec §6.5 names the README, PROGRESS, TODO and the `wiretap:wiretap-markup` skill. Load
`wiretap:wiretap-codebase-core` (its skill-maintenance procedure), `wiretap:wiretap-markup` and `wiretap:wiretap-view`.

**Files:**
- Modify: `README.md`, `docs/PROGRESS.md`, `docs/TODO.md`; `docs/OPEN_BUGS.md` / `docs/POST_WORK_FINDINGS.md` only for
  bugs or anomalies the run found
- Modify (outside the repositories, not committed): `SK/SKILL.md`, `SK/references/commit.md`, a new
  `SK/references/levels.md` if `SKILL.md` would pass 20,000 characters; the "Other users" or renderer line of
  `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-view/SKILL.md` that says markup's
  `map_view` draws the same way
- Modify in `W`: `W/docs/PLAN.md` (the M25 section, line 1026, and the last sentence of D39, line 360),
  `W/docs/PROGRESS.md` (an M25 row)
- Waits on: I6

- [ ] **Step 1: `README.md`**: `map_view` draws through Wiretap's core view (its result text is core's); the `link`
  op, stairs and ladders and the regions they become; `levels` on runs and the home-level rule; the `shared`,
  `link-levels` and `link-wall` rows; the Merge tolerance setting (grid spaces, default 0.5, world, GM only); the
  `map_commit` result fields and replacement rules (own walls and regions by home level; hand-made walls and regions
  never deleted).
- [ ] **Step 2: `docs/PROGRESS.md`**: a section "M2: multi-level maps" (Wiretap's M25): the owner's rulings
  (2026-12-05 design, 2026-12-10 calls and the setting), what shipped, the removal of markup's renderer, and the I6
  counts. `docs/TODO.md`: delete the `map_view` item about `drawView`, `visibleWalls` and `shown` (the code is gone);
  rename "map_view and the background" to "The background"; delete anything else M2 delivered.
- [ ] **Step 3: Skills** (current state, not a changelog): `SK/SKILL.md` (description and file map: `links.js`,
  `opInput.js`, `draftLayer.js`, `levelChecks.js`, `regionData.js`, removed render, plan and encode; `map_view` on core;
  the draft model with links and levels; the check rows; the setting; tests), `SK/references/commit.md` (the order,
  home-level ownership, regions, result). Measure: `(Get-Content -Raw <SK>/SKILL.md).Length` prints a number below
  20000; if not, move a section to `SK/references/levels.md` and leave a routing line. Every line at most 120
  characters.
- [ ] **Step 4: Wiretap docs** (`W/docs/PLAN.md` forward-looking only: no counts, dates or results): the M25 section
  says what the milestone delivers (level links as change-level regions, shared walls, merge suggestions with the
  tolerance setting, `map_view` on the core renderer) with links to this repository's spec and plan; D39's last
  sentence states that markup's `map_view` draws through this renderer. `W/docs/PROGRESS.md`: an M25 row in the format
  of the M24 row (line 34): the markup commits, the I6 counts, the spec and plan paths.
- [ ] **Step 5: Graph**: `graphify update .` in `R` and in `W` — Expected: each completes without error.
- [ ] **Step 6: Verify** — Run: `npm test` — Expected: PASS (line width included).
- [ ] **Step 7: Commit** in `R`: `docs: README, progress and TODO for multi-level maps`. Commit in `W` (its `main`,
  as the earlier markup rows were): `docs: M25 multi-level markup in the plan and progress`. The skill files are outside
  both repositories.

---

## Lanes

Phase 1 (T1 to T7) runs first; every phase-1 task lands and passes its group review before any phase-2 task starts.
Within a phase, tasks with no shared file and no shared resource run at once, at most 4 builders at the same time. Test
tasks and work tasks never run at the same time. e2e runs (T7, I6) run one at a time, and only when no other e2e run
(Wiretap's or titan's) is active. "phase 1" under "Waits on" means every phase-1 task has landed and its group passed.

Shared resources, named once: **Foundry** = the live Foundry server on :30000 and sidecar ports 31416 to 31419;
**dist** = `R/dist/` and `W/dist/` (the e2e global setup builds both); **Data** = the shared Foundry `Data/modules`
folder and the `test-titan` world's module configuration.

Per task: writes, shared resources, waits on, review group, review timing, and whether it is risky.

- **T1 draft tests**: writes `tests/unit/{draftLevels,model,mapEdit,store}.test.js`; resources none; waits on
  nothing; group G1 draft, reviewed at the phase end; not risky.
- **T2 view tests**: writes `tests/unit/{mapView,draftLayer,walls}.test.js`, recycles
  `tests/unit/{plan,encode}.test.js`; resources none; waits on nothing; group G2 view, phase end; not risky.
- **T3 check tests**: writes `tests/unit/{levelChecks,checks,mapCheck,settings}.test.js`; resources none; waits on
  nothing; group G3 checks, phase end; not risky.
- **T4 commit tests**: writes `tests/unit/{regionData,wallData,commit,autoPlan}.test.js`; resources none; waits on
  nothing; group G4 commit, buddy-checked with I4 (the T4 half is reviewed at the phase end); risky.
- **T5 guide tests**: writes `tests/unit/guideSkill.test.js`; resources none; waits on nothing; group G5 guide, phase
  end; not risky.
- **T6 e2e specs**: writes `tests/e2e/{multilevel.spec,scenes,walls,tools.spec,commit.spec}.js`; resources none
  (`--list` only); waits on nothing; group G6 e2e, phase end; not risky.
- **T7 e2e red run**: writes `debug/dumps/` only; resources Foundry, dist, Data; waits on T6; group G6 e2e, phase end;
  not risky.
- **I1 draft**: writes `src/draft/{opInput,links,model,store}.js`, `src/tools/mapEdit.js`; resources none; waits on
  phase 1; group G1, reviewed on landing; not risky.
- **I2 map_view**: writes `src/view/`, `src/tools/mapView.js`, `src/scene/target.js`, `src/auto/*.js` (JSDoc only);
  resources dist (`R/dist/`, for its build check); waits on phase 1; group G2, on landing; not risky.
- **I3 checks**: writes `src/check/`, `src/{settings,constants}.js`, `lang/en.json`, `src/tools/mapCheck.js`; resources
  none; waits on I1; group G3, on landing; not risky.
- **I4 commit**: writes `src/commit/`, `src/tools/mapCommit.js`; resources none; waits on phase 1; group G4, buddy
  check on landing; risky.
- **I5 guide skill**: writes `skills/wiretap-markup/`; resources none; waits on I1, I2, I3, I4; group G5, on landing;
  not risky.
- **I6 every test**: writes `debug/dumps/` only; resources Foundry, dist, Data; waits on I1 to I5; group G6, on
  landing; not risky.
- **I7 docs**: writes `README.md`, `docs/`, `W/docs/{PLAN,PROGRESS}.md`, `SK/`, the wiretap-view skill; resources
  none; waits on I6; group G7 docs, on landing; not risky.

Notes:
- I2 runs `npm run build` in `R`, so it holds `R/dist/`; it must not overlap an e2e run.
- A suggested phase-1 start: T1, T2, T3, T4; then T5, T6; then T7. Phase 2: I1, I2, I4; then I3; then I5; then I6;
  then I7.

Stops:

- Phase gate: no phase-2 task starts until every phase-1 task has landed and its group passed review (T7 to I1).
  **Stops everything.**
- A phase-1 test passes before the work, other than those a task names as pinning kept behaviour (T1 to T5, Step 2).
  **Stops this lane.**
- A file a T task's search finds is listed by another phase-1 task (T1 to T6). **Stops this lane** (wait, then go on).
- Live Foundry or a sidecar port is busy, or another e2e run is active (T7 Step 1, I6 Step 3). **Stops this lane.**
- An e2e test fails in T7 for a reason other than the missing feature (T7 Step 2). **Stops this lane.**
- A prefixed e2e scene is left after a run, or the world state is not restored (T7 Step 2, I6 Step 4). **Stops
  everything.**
- A phase-2 builder finds a phase-1 test wrong (every I task). **Stops this lane.**
- The `map_edit` listed definition passes 800 B with `levels` declared (I1 Step 3). **Stops this lane.**
- Wiretap's create path refuses the region data (nested `behaviors`) or a mixed wall and region delete (I4, I6).
  **Stops everything.**
- Any test, lint or build failure in the full run, Wiretap's suite included (I6). **Stops everything.**
- `SK/SKILL.md` cannot be brought under 20,000 characters by moving sections to references (I7 Step 3). **Stops this
  lane.**
- The buddy check ends with a disagreement the reviewers did not settle (I4 with T4). **Stops this lane.**
- A third fix round still leaves review findings open (any group). **Stops this lane.**

---

## Controller calls and choices

Values a builder cannot choose alone, each a **controller call** the owner can see:

1. **Setting: key `mergeTolerance`, world scope, `restricted: true`, `config: true`, `type: Number`, default 0.5,
   range 0 to 5 in steps of 0.05; any other stored value reads as 0.5.** Controller call. Reason: the owner ruled a
   world setting in grid spaces with default 0.5 (spec §6.4, §8); GM-only like the window style setting; 0 means
   exact matches only and five spaces is past any wall's thickness.
2. **Flags: walls `{ home, run, opening? }`, regions `{ home, link }`; ownership is `home` equal to the committed
   level.** Controller call. Reason: spec §9 asks the flag to record the home level and the run or link id; the same
   field for walls and regions gives one replacement rule.
3. **A tool wall with no `home` (committed before this milestone) is left alone: not own, not hand-made, never
   deleted, not counted.** Controller call. Reason: no migration is allowed (unpublished module), and leaving it is the
   only choice that cannot delete a wall the owner wants; the GM removes such walls by hand.
4. **Row bounds: the three new row kinds share the existing 40-row cap (`ISSUE_ROWS_MAX`) and `counts`; no separate
   cap.** Controller call. Reason: spec §6.4 says "bounded like the other rows"; the result stays within its 4,000 B
   budget.
5. **Row forms `['link-levels', id]`, `['link-wall', id, level, ref]` (`ref` a wall id or `'<home>:<run>'`),
   `['shared', run, otherLevel, otherRun]`, rows for the checked level's draft only.** Controller call. Reason: an
   agent acts on the draft it checked; the level and ref tell it which wall or draft to look at.
6. **Shared match: same kind, and every point of each run within the tolerance of the other run's line.** Controller
   call. Reason: spec §6.4 "points match within the merge tolerance"; tracing the same wall on two floors seldom gives
   the same corner count, so point-to-line distance is used, and a wall and a fence in one place are not one wall.
7. **`link-wall` walls: committed walls with `move !== 0` and `door === 0`; drafted wall and fence runs outside door,
   secret, gap and unknown spans; proper crossings only.** Controller call. Reason: stairs are reached through doors
   and gaps; only a wall that blocks movement cuts the stairs off.
8. **Region data: name `Stairs <id>` or `Ladder <id>`, one polygon shape, the link's levels, one `changeLevel`
   behaviour, the flag; other fields Foundry's defaults.** Controller call. Reason: a region needs a non-blank name
   (`FV/common/documents/region.mjs:52`); Foundry's defaults (visible on the unlocked layer, no restriction) match a
   hand-made region.
9. **`levels: ['all']` in an op for every level, stored on the run as `'all'`.** Controller call. Reason: Wiretap's
   schema subset allows one type per node (`W/shared/schemaValidate.js:673`), so `levels` is a list.
10. **`map_view` passes `tiles: 'none'` and returns core's result unchanged** (its text becomes `{ scene, level,
    region, scale, overlays, legend }`; `step`, `overlay` and `shown` go). Controller call. Reason: the markup tools
    read only the level background, and today's `map_view` draws no tiles; spec §6.1 makes `map_view` thin.

Choices the spec leaves open, recorded so a reviewer can check them:

- `map_commit` refuses `LEVELS_INVALID` and `LINK_LEVELS_INVALID` before any write, as it refuses unclassified
  openings that `map_check` reports; `link-wall` rows never refuse.
- `map_edit` refuses a run's levels without its home level or with a level the scene lacks at once (no check row
  exists for runs); a link's levels are judged by `map_check` (spec §6.2's `link-levels` row).
- `add` takes `levels` with `set`'s rules: an op field the op ignored would drop a shared mark without a word.
- Link kind defaults to `stairs`, as a run's kind defaults to `wall`.
- `split` gives both halves the run's levels; `join` keeps the levels of the run named by `id`.
- A draft holding links and no runs commits (spec §6.2 makes links part of the draft); as today, the draft is the
  whole of what the tool owns on its home level, so its commit replaces every earlier own wall and region of that
  level.
- Walls and regions are deleted in one list, so Ask shows one GM question per chunk of 500.
- `map_view` draws the draft of the viewed level only; a shared run shows on its home level's view.
- Spec §6.2 says a re-commit deletes the tool's own regions "on those levels"; spec §9 (later, settled) makes the
  home level the owner, and the plan follows §9.

## Self-review

- Spec coverage: G1 (T2, I2, T6), G2 (T1, T3, T4, I1, I3, I4, T6), G3 (T1, T4, I1, I4, T6), G4 and the setting (T3,
  I3), guide skill (T5, I5), docs and skill (I7), e2e list of §7 (T6, T7, I6), acceptance including Wiretap's suite
  (I6). Non-goals (stair detection, elevation-based levels, auto-wall changes) have no task; auto walls only gains a
  kept-behaviour test (T4).
- Types: `Draft`, `Link`, `EditBounds`, `LevelContext`, `WallOptions.home` and the commit result are defined once in
  File structure and used with the same names in T1 to T6 and I1 to I5.
