# wiretap-markup auto walls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development with dispatching-sdd-agents
> to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the agent tool `map_draft` with one auto-walls function that finds walls in a level background,
shows the GM a confirmation dialog and places the walls, run from a Walls-controls button, a macro, or the agent tool
`map_auto_walls` when the user asks for it.

**Architecture:** A new folder `src/auto/` holds the shared function `runAutoWalls(options, deps)`: resolve the scene
and level, run the existing detector on the background (`detectLevelRuns`, the code moved out of `map_draft`), build
wall data with the same table `map_commit` uses (flag `source: 'auto'`), ask through a `DialogV2.confirm` dialog,
then create the new walls and delete only the earlier auto walls. The button and the macro write through Foundry
directly (`foundryWriter`); the agent tool writes through Wiretap's `ctx.core` (`coreWriter`). `map_draft`, its stored
draft and the draft fields only it set are removed.

**Tech Stack:** JavaScript ES2022, Foundry VTT v14 (ApplicationV2 `DialogV2`, `getSceneControlButtons`), Vite 8,
vitest 4 (node environment), Playwright 1.60 (headless, Wiretap's e2e gate sidecar, the MCP SDK client).

**Spec:**
`docs/specs/2026-12-04-wiretap-markup-auto-walls-design.md` in this repository (`R` below).
Owner's words: `C:/Users/emper/.claude/work/map-markup/user-words.md` (sections from "2026-12-03 evening" on).

**Roots used below:**
- `R` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup` (this repository; branch `m1-map-markup`).
- `W` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap` (Wiretap; read only except Task 8's one table row).
- `FV` = `C:/FoundryVTT/V14/foundry` (Foundry v14 source; read only).
- `SK` = `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-markup` (the codebase skill).

Every path in a task is relative to `R` unless it starts with `W/`, `FV/`, `SK/` or a drive letter.

Execution method: one at a time (superpowers:subagent-driven-development with dispatching-sdd-agents)

## Global Constraints

Include this whole section in every task's dispatch; every task's requirements include it.

- The owner asked to turn the draft tool into "an automated function that can be run from a button or macros or
  agents, but agents doing mark up on their own should not start from it", ending in a "Confirmation dialog", for
  "when you want to do it by hand, but want something to start with". Work outside that ask is out of scope: report
  it, do not build it.
- Auto walls never changes or deletes a wall it did not place: hand-made walls and walls `map_commit` wrote stay as
  they are. Walls are never placed without the dialog, except through the macro option `confirm: false`.
- No aliases, shims or deprecation paths for `map_draft`: Wiretap and this module are unpublished.
- Platform: Foundry VTT v14 only. Plain JavaScript, no Svelte, no styles. No new dependency (stop and report if one
  seems needed). `src/` imports nothing from Wiretap; it uses only the hook `wiretap.registerTools`
  (`api.apiVersion === 1`, `registerTool`, `registerSkill`) and in handlers `ctx.core`, `ctx.shape`, `ctx.dom`,
  `ctx.signal`. Foundry's own globals (`game`, `ui`, `foundry`, `Hooks`, `document`) are not Wiretap surface.
- Every refusal is a `MarkupError(code, text)` from `src/errors.js` (message `CODE: text`, short), because Wiretap
  cuts any other error message to 256 UTF-8 bytes and reports it as `OP_FAILED`.
- Positions are Foundry scene coordinates (the canvas including the padding offset, the numbers `Wall.c` stores).
- Every line of every tracked file is at most 120 characters (`tests/unit/lineWidth.test.js` fails otherwise), Markdown
  tables included; `package-lock.json` is the only file skipped.
- Code style (Wiretap's): multi-line `{}` for every conditional scope; objects with more than one property and arrays
  with more than one entry are multi-line; every variable has a JSDoc type and a one-line comment; every function has a
  JSDoc block with purpose, typed params (`{Type} [optional] - description`), typed return and `@throws`. Comments say
  what the code does or why, in the present tense; no task, plan or spec references, no history; only a plain `TODO:`
  marker, logged in `docs/TODO.md`. `src/log.js` is the only console sink; no `console.log`, no dynamic import.
- Nothing deletes files permanently: remove a tracked file with `trash <path>` (forward slashes; check it is gone),
  then `git add <path>`. Never `rm`, `git rm`, `unlink`, `rmSync` or `rimraf`. Debug output goes to `debug/dumps/`.
- e2e: headless only. One e2e run at a time on this machine (Wiretap's and titan's included): Foundry on :30000, the
  sidecar ports 31416-31419, Wiretap's `dist/` and the `test-titan` world's module configuration are shared. Free when
  `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State Listen` returns nothing and no e2e run is
  active. Every wait inside a loaded page (`expect.poll`, `waitForFunction`, `toPass`, `toBeVisible`, explicit
  `timeout:`) is at most 1,000 ms, except world boot, login, page reload, the build, per-test limits and a wait on
  Foundry drawing a scene's canvas. A wait that needs longer is a defect to report, not a limit to raise. Documents the
  e2e creates are valid, named with the prefix `Wiretap Markup E2E ` and removed in a `finally`.
- Tests make no assertion on wall-clock duration.
- Commit each task as one commit once `npm test` and `npm run eslint` pass, the message ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push.
- Bugs found go to `docs/OPEN_BUGS.md`, deferrals to `docs/TODO.md`; report each one in the task report at once.

## Review Focus

1. A second run on a level that also holds hand-made walls, walls `map_commit` wrote, auto walls of another level and
   (with `region`) auto walls outside the region: only the earlier auto walls of this level (inside the region) go.
   Pinned by Task 4 (`autoPlan.test.js`) and Task 7 (macro e2e).
2. `map_commit` after auto walls: auto walls are hand-made walls to it (never deleted as its own, counted toward the
   20-wall ask). Pinned by Task 3 (`commit.test.js`) and Task 7 (macro e2e).
3. An agent call that times out while the dialog is open: the dialog closes and nothing is written. Pinned by Task 5
   (`dialog.test.js`, abort closes the dialog) and Task 4 (`autoWalls.test.js`, abort after the dialog writes nothing).
4. Map deletes set to Always deny (or an Ask the GM denies) on an agent run: the new walls are placed, the earlier auto
   walls stay, and the result says so. Pinned by Task 4 (`autoWalls.test.js`) and Task 7 (agent e2e).
5. A background or region where the detector finds no wall: `NO_WALLS_FOUND` before any dialog, nothing changed.
   Pinned by Task 4 (`autoWalls.test.js`).

## Model/Effort directives

- Implementers: `wiretap:foundry-module-dev` for client code under `src/`; `wiretap:wiretap-coder` for tests, the e2e
  spec, the guide skill and docs.

| Task | Implementer |
|---|---|
| 1 Remove `map_draft`; move detection to `src/auto/detectWalls.js` | `wiretap:foundry-module-dev` |
| 2 Guide skill: trace by hand | `wiretap:wiretap-coder` |
| 3 Auto-wall marking in the wall data and `map_commit` | `wiretap:foundry-module-dev` |
| 4 `runAutoWalls`, the plan and the writers | `wiretap:foundry-module-dev` |
| 5 Dialog, Walls button and macro API | `wiretap:foundry-module-dev` |
| 6 Agent tool `map_auto_walls` | `wiretap:foundry-module-dev` |
| 7 e2e: button, macro and agent paths | `wiretap:wiretap-coder` |
| 8 README, PROGRESS, TODO and the codebase skill | `wiretap:wiretap-coder` |

- Reviewers after each task: `wiretap:wiretap-spec-reviewer`, then `wiretap:wiretap-code-reviewer`. Three fix rounds
  at most per task (dispatching-sdd-agents rules).
- Final review: `sdd-final-reviewer` over the whole branch, its dispatch carrying the Global Constraints above and
  Wiretap's project rules (`W/.claude/CLAUDE.md`).

## Buddy-check directives

- Declined 2026-12-04 by the dispatcher under the owner's delegated authority: the change writes only through Foundry as
  the GM or through Wiretap's `ctx.core`, and adds no security boundary.
- Dispatcher ruling: the agent tool's dialog shows on the GM browser that runs the call, the same place Wiretap's own
  write-approval window shows (Wiretap M22). No Wiretap routing change. All other points the plan settles are accepted.

## File Structure

- `src/auto/detectWalls.js` (new): working size, region clipping, detector call, working-pixel to scene mapping.
- `src/auto/autoPlan.js` (new): unknown openings to gaps, earlier auto walls, the wall data and counts.
- `src/auto/writers.js` (new): the Foundry writer and the Wiretap `ctx.core` writer.
- `src/auto/autoWalls.js` (new): `runAutoWalls` (the shared order), `foundryDeps`, `autoWalls` (the macro API).
- `src/auto/dialog.js` (new): the dialog text and `confirmAutoWalls`.
- `src/auto/controls.js` (new): the Walls-controls tool and its click handler.
- `src/tools/mapAutoWalls.js` (new): the agent tool.
- Modified: `src/index.js`, `src/constants.js`, `src/tools/index.js`, `src/draft/model.js`, `src/view/render.js`,
  `src/commit/wallData.js`, `src/commit/commit.js`, `lang/en.json`, `skills/wiretap-markup/*`, `README.md`,
  `docs/PROGRESS.md`, `docs/TODO.md`, the unit tests named per task, `tests/e2e/tools.spec.js`,
  `tests/e2e/commit.spec.js`.
- Removed (recycled with `trash`): `src/tools/mapDraft.js`, `tests/unit/mapDraft.test.js`.
- New tests: `tests/unit/detectWalls.test.js`, `autoPlan.test.js`, `writers.test.js`, `autoWalls.test.js`,
  `dialog.test.js`, `controls.test.js`, `mapAutoWalls.test.js`; `tests/e2e/walls.js` (helpers moved out of
  `commit.spec.js`), `tests/e2e/autoWalls.spec.js`.
- `src/draft/store.js` stays: `map_edit`, `map_view`, `map_check` and `map_commit` keep the agent's draft in it.

---

### Task 1: Remove map_draft; move detection to src/auto/detectWalls.js

The owner asked to turn the draft tool into an automated function, and the spec removes `map_draft` and the
in-memory draft it made, so the other tools work on agent-made drafts only. This task removes the tool, its stored
draft and the draft fields only it set, and keeps its detection code as `src/auto/detectWalls.js` for auto walls.

**Read first:** `src/tools/mapDraft.js`, `tests/unit/mapDraft.test.js`, `src/draft/model.js` (typedefs, `createDraft`,
the `split` and `join` ops), `src/view/render.js`, `src/scene/target.js`, `src/scene/background.js`,
`tests/e2e/tools.spec.js`. Invoke the `wiretap:wiretap-markup` skill first.

**Files:**
- Create: `src/auto/detectWalls.js`, `tests/unit/detectWalls.test.js`
- Remove (`trash`, then `git add`): `src/tools/mapDraft.js`, `tests/unit/mapDraft.test.js`
- Modify: `src/tools/index.js` (drop `mapDraftTool`), `src/draft/model.js`, `src/view/render.js`,
  `tests/unit/model.test.js`, `tests/unit/store.test.js`, `tests/unit/mapEdit.test.js`, `tests/unit/checks.test.js`,
  `tests/unit/mapCheck.test.js`, `tests/unit/commit.test.js`, `tests/unit/mapView.test.js`, `tests/e2e/tools.spec.js`

**Interfaces:**
- Consumes: `detectRuns(image, spacePx, signal)` (`src/detect/detect.js`), `DetectedRun` (`src/detect/runs.js`),
  `MapTarget`, `requireBackground` (`src/scene/target.js`), `loadImage`, `rethrowUnreadable`
  (`src/scene/background.js`), `createDraft` (`src/draft/model.js`), `Region` (`src/view/plan.js`).
- Produces (`src/auto/detectWalls.js`):

```js
export const DETECT_WORK_MAX_SIDE = 2048;
export function workSize(naturalWidth: number, naturalHeight: number): { width: number, height: number };
export function toSceneRuns(runs: DetectedRun[], frame: { rect: Region, workWidth: number, workHeight: number }): Draft;
export function clipToScene(rect: Region, region?: number[]): Region; // REGION_INVALID when nothing is left
export async function detectLevelRuns(
   target: MapTarget,
   options: { document: Document, region?: number[], signal?: AbortSignal },
   deps = { loadImage, detectRuns },
): Promise<{ draft: Draft, region: Region, work: { width: number, height: number } }>;
```

- Produces (`src/draft/model.js`): `createDraft(): Draft` with no argument; `Draft` is
  `{ runs: Run[], nextRun: number, nextOpening: number }` (no `source`); `Run` has no `confidence`.

**Rules and values:**
- `workSize` and `toSceneRuns` move unchanged from `mapDraft.js` (with the private `toSceneOffset`), except that
  `toSceneRuns` builds with `createDraft()` and does not copy `confidence`. `summarize` and `DRAFT_WORK_MAX_SIDE` go;
  the cap is `DETECT_WORK_MAX_SIDE = 2048`.
- `clipToScene(rect, region)`: no region returns a copy of `rect`; else the intersection of `[x, y, width, height]`
  with `rect`, edges rounded to whole px; a width or height of 0 or less throws
  `MarkupError('REGION_INVALID', 'The region has no area inside the scene rectangle.')`.
- `detectLevelRuns`: `requireBackground(target)`, `deps.loadImage(options.document, src)`, `region =
  clipToScene(target.rect, options.region)`; the crop in image px is `sx = (region.x - rect.x) * naturalWidth /
  rect.width` (y, width and height alike); `work = workSize(sw, sh)`; draw with
  `drawImage(image, sx, sy, sw, sh, 0, 0, work.width, work.height)` on a canvas of `options.document` (2D context with
  `willReadFrequently: true`); `getImageData` inside `try`, errors through `rethrowUnreadable`;
  `spacePx = target.gridSize * work.width / region.width`; `deps.detectRuns(pixels, spacePx, options.signal)`; one
  macrotask yield, then `options.signal?.throwIfAborted()` (detection is synchronous, so the timer of a timed-out call
  fires only after it); `toSceneRuns(runs, { rect: region, workWidth, workHeight })`.
- `model.js`: drop the `source` parameter and field, the `confidence` typedef line and the two places `split` and
  `join` carry or clear `confidence`. Every test fixture that sets `source` or calls `createDraft('trace')` or
  `createDraft('draft')` drops it.
- `render.js`: runs are drawn with a solid line; `LOW_CONFIDENCE_DASH` and its `setLineDash` choice go.
- `MARKUP_TOOLS` order becomes `map_view`, `map_edit`, `map_check`, `map_commit`.
- `tools.spec.js`: delete the test "map_draft drafts the synthetic map at the padded scene positions"; in the
  `map_check` test, build the opening with `map_edit` instead of `map_draft` (ops: `add` a run from
  `[sceneX + 100, sceneY + 100, sceneX + 900, sceneY + 100]`, then `opening` on `r1` from
  `[sceneX + 300, sceneY + 100, sceneX + 340, sceneY + 100]`, kind left unknown); its assertions stay.

- [x] **Step 1: Write the failing tests** in `tests/unit/detectWalls.test.js` (move the `workSize`, `toSceneRuns` and
  "another aspect" tests from `mapDraft.test.js`, minus `confidence` and `source`), plus:

```js
it('toSceneRuns maps working pixels onto the padded scene rectangle', () => {
   const draft = toSceneRuns([{ points: [100, 50, 300, 50], openings: [{ from: 40, to: 60 }], confidence: 'high' }],
      { rect: { x: 250, y: 200, width: 2000, height: 1000 }, workWidth: 1000, workHeight: 500 });
   expect(draft).toEqual({ runs: [{ id: 'r1', kind: 'wall', points: [450, 300, 850, 300],
      openings: [{ id: 'o1', from: 80, to: 120, kind: 'unknown' }] }], nextRun: 2, nextOpening: 2 });
});
it('clipToScene keeps the scene rectangle, clips a region and refuses one outside', () => {
   const rect = { x: 250, y: 200, width: 1000, height: 800 };
   expect(clipToScene(rect)).toEqual(rect);
   expect(clipToScene(rect, [100, 300, 400, 2000])).toEqual({ x: 250, y: 300, width: 250, height: 700 });
   expect(() => clipToScene(rect, [0, 0, 100, 100])).toThrow(/^REGION_INVALID/);
});
it('detectLevelRuns crops the region from the background and passes spacePx in working pixels', async () => {
   // target rect { x: 250, y: 200, width: 1000, height: 800 }, gridSize 50, image 2000 x 1600,
   // region [250, 200, 500, 400]: drawImage gets (image, 0, 0, 1000, 800, 0, 0, 1000, 800);
   // the fake detectRuns sees spacePx 100 and the signal;
   // result.region equals { x: 250, y: 200, width: 500, height: 400 }
});
it('detectLevelRuns maps runs onto the region, not the whole scene rectangle', async () => {
   // fake detectRuns returns [{ points: [0, 0, 1000, 0], openings: [] }] for the crop above;
   // result.draft.runs[0].points equals [250, 200, 750, 200]
});
it('detectLevelRuns refuses a level with no background before loading', ...);        // NO_BACKGROUND, loadImage unused
it('detectLevelRuns refuses unreadable pixels with BACKGROUND_UNREADABLE', ...);     // SecurityError from getImageData
it('detectLevelRuns throws when the signal aborts during detection', ...);            // abort on the next macrotask
```

  In `model.test.js`: `createDraft()` equals `{ runs: [], nextRun: 1, nextOpening: 1 }`; delete the
  `createDraft('draft')` assertion. In `mapView.test.js`: the tool-order list is the four names above.
- [x] **Step 2:** Run `npx vitest run tests/unit/detectWalls.test.js tests/unit/model.test.js`. Expected: FAIL
  (`detectWalls.js` does not exist; `createDraft()` still has `source`).
- [x] **Step 3:** Create `src/auto/detectWalls.js`; change `model.js`, `render.js`, `src/tools/index.js` and the
  fixtures named under Files; recycle `src/tools/mapDraft.js` and `tests/unit/mapDraft.test.js` with `trash`.
- [x] **Step 4: Verify.** `npm test` passes; `npm run eslint` reports 0 errors and 0 warnings;
  `rg -n "map_draft|mapDraft|summarize|LOW_CONFIDENCE|createDraft\('" src tests` prints nothing. With the shared
  resources free: `npx playwright test tests/e2e/tools.spec.js` passes every test; then `npm run build` and
  `npm run check:release` pass.
- [x] **Step 5: Commit** `refactor: remove map_draft and keep its detection in src/auto/detectWalls.js`.

### Task 2: Guide skill: agents trace by hand

The owner ruled that agents marking up a map on their own do not start from the code-made draft; auto walls is
something the user may ask for. This task rewrites the guide skill so tracing by hand is the workflow and the auto-walls
tool appears only as a user-requested action.

**Read first:** `skills/wiretap-markup/SKILL.md`, `skills/wiretap-markup/reference.md`, `tests/unit/guideSkill.test.js`,
the spec's Design section (tool name `map_auto_walls`, its arguments `scene`, `level`, `region`, `timeoutMs`).

**Files:**
- Modify: `skills/wiretap-markup/SKILL.md`, `skills/wiretap-markup/reference.md` (only if it names `map_draft` or the
  code-made draft), `tests/unit/guideSkill.test.js`

**Interfaces:**
- Consumes: `MARKUP_TOOLS` (`src/tools/index.js`, after Task 1: four tools). Task 6 adds `map_auto_walls`; the
  existing test "names every tool by its full MCP name" then requires the name this task already writes.

**Content (SKILL.md):**
- Tools list: drop `map_draft`; add `mcp__wiretap__wiretap-markup__map_auto_walls`: "Only when the user asks for auto
  walls: finds walls in the background, shows the GM a confirmation dialog and places rough walls the GM finishes by
  hand. Never the start of your own markup. Pass `timeoutMs: 300000` so the GM has time to answer."
- Order of work, step 1 becomes
  "`map_view` the whole map, then trace each wall with `map_edit` `add` ops, a few runs per call." Remove the
  "weak draft" sentence of step 4 and the sentence "A drafted wall has two points, so `insert` an inner point before
  you `split` it."; "The draft's openings start as `unknown`" becomes "A new opening starts as `unknown`".
- Existing walls: add "Walls placed by auto walls count as hand-made walls: `map_commit` keeps them and counts them
  toward the 20."
- Body stays within 120 lines; the frontmatter is unchanged.

- [x] **Step 1: Write the failing test** in `guideSkill.test.js`: replace the describe "the guide skill, drafted walls"
  with:

```js
describe('the guide skill, auto walls', () => {
   it('makes tracing the workflow and offers auto walls only on the user\'s request', () => {
      expect(SKILL).not.toContain('map_draft');
      expect(SKILL).toContain('mcp__wiretap__wiretap-markup__map_auto_walls');
      expect(SKILL).toMatch(/Only when the user asks for auto walls/);
      expect(SKILL).toMatch(/Never the start of your own markup/);
      expect(SKILL).toContain('timeoutMs: 300000');
      expect(SKILL).toMatch(/auto walls count as hand-made walls/);
   });
});
```

- [x] **Step 2:** Run `npx vitest run tests/unit/guideSkill.test.js`. Expected: FAIL on `map_draft`.
- [x] **Step 3:** Rewrite the skill text as above.
- [x] **Step 4: Verify.** `npm test` and `npm run eslint` pass.
- [x] **Step 5: Commit** `docs: the guide skill makes tracing the workflow and names auto walls as a user request`.

### Task 3: Auto-wall marking in the wall data and map_commit

The spec marks placed walls with `flags['wiretap-markup'].source = 'auto'` and has `map_commit` treat them as
hand-made walls, since they belong to the GM once placed. This task adds the marking option to the shared wall-data
builder and changes `map_commit`'s own-wall test, and exports the commit helpers auto walls reuses.

**Read first:** `src/commit/wallData.js`, `src/commit/commit.js`, `src/constants.js`, `tests/unit/wallData.test.js`,
`tests/unit/commit.test.js` (its `makeWall`, `makeScene` helpers).

**Files:**
- Modify: `src/constants.js`, `src/commit/wallData.js`, `src/commit/commit.js`, `tests/unit/wallData.test.js`,
  `tests/unit/commit.test.js`

**Interfaces:**
- Produces:

```js
// src/constants.js
export const AUTO_SOURCE = 'auto'; // the flag source of walls auto walls placed
// src/commit/wallData.js: WallOptions gains [source]
/** @property {'auto'} [source] - Marks every wall's flag with this source. */
// src/commit/commit.js: now exported
export const COMMIT_CHUNK = 500;          // already exported
export const FAILURE_TEXT_MAX = 160;
export const REASON_MAX = 500;
export function cutUtf8(text: string, maxBytes: number): string;
export function chunksOf(items: object[], size: number): object[][];
```

**Rules and values:**
- With `options.source` set, every flag is `{ source, run }` (plus `opening` on opening pieces), `source` first;
  without it the flag is unchanged.
- `levelWalls`: a wall is `own` only when it carries `flags['wiretap-markup']` and its `source` is not `AUTO_SOURCE`;
  an auto wall is sorted like a hand-made wall (every-level, this-level-alone, or neither).

- [x] **Step 1: Write the failing tests:**

```js
// wallData.test.js
it('marks every wall with the source when one is given', () => {
   const walls = runsToWallData([{ id: 'r1', kind: 'wall', points: [0, 0, 100, 0],
      openings: [{ id: 'o1', from: 40, to: 60, kind: 'door' }] }], { ...OPTIONS, source: 'auto' });
   expect(walls.map((wall) => wall.flags['wiretap-markup'])).toEqual([
      { source: 'auto', run: 'r1' }, { source: 'auto', run: 'r1', opening: 'o1' }, { source: 'auto', run: 'r1' }]);
});
// commit.test.js
it('sorts an auto wall as hand-made: never its own, counted toward the ask', async () => {
   // two-level scene: 21 walls flagged { source: 'auto', run: 'r1' } set to this level alone
   // levelWalls: own [] and other has 21 entries;
   // commit without userAsked rejects /^OTHER_WALLS_ASK: The level has 21 /
   // with userAsked: true the deletes hold only the module's own walls (none here): core.deleteDocuments not called
});
```

- [x] **Step 2:** Run `npx vitest run tests/unit/wallData.test.js tests/unit/commit.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the option, the `levelWalls` change and the exports.
- [x] **Step 4: Verify.** `npm test` and `npm run eslint` pass.
- [x] **Step 5: Commit** `feat: mark auto walls with source auto; map_commit treats them as hand-made`.

### Task 4: runAutoWalls, the plan and the writers

The spec's one function finds walls, asks the GM, then places them and replaces only the earlier auto walls; the
button and macro write through Foundry and the agent tool through Wiretap. This task builds the order of that
function with its collaborators injected, the pure planning step and the two writers. The dialog, notice and Foundry
wiring come in Task 5.

**Read first:** `src/auto/detectWalls.js` (Task 1), `src/commit/commit.js` and `src/commit/wallData.js` (Task 3),
`src/view/walls.js` (`wallsOnLevel`), `src/scene/target.js`, `src/settings.js`, `tests/unit/commit.test.js` (fake
scene and core helpers to copy the style of).

**Files:**
- Create: `src/auto/autoPlan.js`, `src/auto/writers.js`, `src/auto/autoWalls.js`, `tests/unit/autoPlan.test.js`,
  `tests/unit/writers.test.js`, `tests/unit/autoWalls.test.js`

**Interfaces:**
- Consumes: `detectLevelRuns`, `Region` (Task 1); `AUTO_SOURCE`, `runsToWallData` with `source`, `COMMIT_CHUNK`,
  `chunksOf`, `cutUtf8`, `FAILURE_TEXT_MAX`, `REASON_MAX` (Task 3); `wallsOnLevel`; `resolveTarget`, `MapTarget`;
  `MarkupError`.
- Produces:

```js
// src/auto/autoPlan.js
/** @typedef {{ data: object[], doors: number, windows: number, gaps: number, earlier: object[] }} AutoWallsPlan */
export function openingsAsGaps(draft: Draft): Draft; // a copy; kind 'unknown' becomes 'gap'
export function earlierAutoWalls(scene: object, levelId: string, region?: Region): object[];
export function planAutoWalls(target: MapTarget, draft: Draft,
   options: { windowStyle: string, region?: Region }): AutoWallsPlan;
// src/auto/writers.js
/** @typedef {{ create: (data: object[]) => Promise<unknown>,
 *    remove: (walls: object[]) => Promise<unknown> }} WallWriter */
export function foundryWriter(scene: object): WallWriter;
export function coreWriter(core: { createDocuments: Function, deleteDocuments: Function }, scene: object,
   reason: string): WallWriter;
// src/auto/autoWalls.js
/** @typedef {{ sceneId?: string, levelId?: string, region?: number[], confirm?: boolean }} AutoWallsOptions */
/** @typedef {{ sceneName: string, levelName: string, walls: number, doors: number, windows: number,
 *    replaced: number }} AutoWallsSummary */
/** @typedef {{ placed: number, replaced: number, doors: number, windows: number, gaps: number,
 *    deleteError?: string, note?: string }} AutoWallsResult */
/** @typedef {object} AutoWallsDeps
 * @property {boolean} isGM @property {typeof resolveTarget} resolve @property {typeof detectLevelRuns} detect
 * @property {() => string} readWindowStyle
 * @property {(summary: AutoWallsSummary, signal?: AbortSignal) => Promise<boolean>} confirm
 * @property {{ start: () => unknown, end: (handle: unknown) => void }} notice
 * @property {() => Promise<void>} paint
 * @property {(target: MapTarget, reason: string) => WallWriter} writer
 * @property {Document} document @property {AbortSignal} [signal] */
export const AUTO_WALLS_NOTE =
   'The scene keeps the earlier auto walls and the new ones until the earlier ones are deleted.';
export async function runAutoWalls(options: AutoWallsOptions, deps: AutoWallsDeps): Promise<AutoWallsResult | null>;
```

**Rules and values:**
- `earlierAutoWalls`: `wallsOnLevel(scene, levelId)` whose `flags['wiretap-markup']?.source === AUTO_SOURCE`; with a
  region, only walls whose both ends (`c[0..1]`, `c[2..3]`) lie inside it, edges included.
- `planAutoWalls`: `data = runsToWallData(openingsAsGaps(draft).runs, { levelId, gridSize, distance, windowStyle,
  source: AUTO_SOURCE })`; `doors` counts openings of kind `door` or `secret`, `windows` kind `window`, `gaps` kind
  `gap` (after the conversion); `earlier = earlierAutoWalls(target.scene, target.levelId, options.region)`.
- `foundryWriter`: `scene.createEmbeddedDocuments('Wall', data)` and
  `scene.deleteEmbeddedDocuments('Wall', walls.map((wall) => wall.id))`. `coreWriter`:
  `core.createDocuments({ documentName: 'Wall', parentUuid: scene.uuid, data })` and
  `core.deleteDocuments({ uuids: walls.map((wall) => wall.uuid), reason })`.
- `runAutoWalls` order:
  1. `!deps.isGM`: `MarkupError('GM_ONLY', 'Auto walls runs only for a GM.')`.
  2. `target = deps.resolve({ scene: options.sceneId, level: options.levelId })`.
  3. `handle = deps.notice.start()`; then, in `try`, `await deps.paint()` and
     `found = await deps.detect(target, { document: deps.document, region: options.region, signal: deps.signal })`;
     `finally` `deps.notice.end(handle)`.
  4. No run in `found.draft`: `MarkupError('NO_WALLS_FOUND', 'No walls were found in the level background.')`.
  5. `plan = planAutoWalls(target, found.draft, { windowStyle: deps.readWindowStyle(), region: options.region ===
     undefined ? undefined : found.region })` (no region: every earlier auto wall of the level is replaced).
  6. Unless `options.confirm === false`: `ok = await deps.confirm({ sceneName: target.scene.name, levelName:
     target.level.name, walls: plan.data.length, doors, windows, replaced: plan.earlier.length }, deps.signal)`, then
     `deps.signal?.throwIfAborted()`; `ok` false returns `null`.
  7. `writer = deps.writer(target, reason)`, reason `Replace <n> auto walls on <scene name>, level <level name>.`
     cut to `REASON_MAX`.
  8. Create in chunks of `COMMIT_CHUNK`; a failure throws `MarkupError('PLACE_FAILED', '<done> of <total> walls placed,
     then: ' + cutUtf8(message, FAILURE_TEXT_MAX))`.
  9. Remove `plan.earlier` in chunks of `COMMIT_CHUNK`; a failure is caught: `deleteError` is the error's `code` and
     `': '` (when it has one) plus its message cut to `FAILURE_TEXT_MAX` bytes, and `note` is `AUTO_WALLS_NOTE`.
  10. Return `{ placed: data.length, replaced: <walls deleted>, doors, windows, gaps }` plus `deleteError` and `note`
      when set.

- [x] **Step 1: Write the failing tests** (fake deps: `resolve` returns a target over a fake scene with `walls` and
  `levels`; `detect` returns a fixed draft; `writer` records calls):

```js
// autoPlan.test.js
it('openingsAsGaps turns unknown openings into gaps and leaves the input alone', ...);
it('earlierAutoWalls keeps only auto walls of the level, inside the region when one is given', () => {
   // scene walls: auto on L1 inside, auto on L1 outside the region, auto on L2, flagged { run } (map_commit),
   // unflagged hand-made: without region -> the two L1 auto walls; with region -> only the inside one
});
it('planAutoWalls marks the data as auto and counts doors, windows and gaps', () => {
   // draft: one run with openings door, secret, window, unknown -> doors 2, windows 1, gaps 1;
   // every data flag has source 'auto'; the unknown opening writes no wall
});
// writers.test.js
it('foundryWriter creates and deletes walls through the scene by id', ...);
it('coreWriter creates with the scene uuid and deletes by uuid with the reason', ...);
// autoWalls.test.js
it('refuses a non-GM with GM_ONLY before resolving anything', ...);
it('shows the notice around detection and ends it when detection throws', ...);
it('refuses NO_WALLS_FOUND when the detector finds no run, before the dialog', ...);  // confirm and writer unused
it('asks with the scene, level and counts, then creates before it removes the earlier auto walls', async () => {
   // confirm receives { sceneName, levelName, walls: data.length, doors, windows, replaced: earlier.length };
   // writer calls in order: create..., remove...; result { placed, replaced, doors, windows, gaps }
});
it('returns null and writes nothing when the GM cancels', ...);
it('skips the dialog with confirm false', ...);
it('writes nothing when the signal aborts while the dialog is open', ...);    // rejects; writer never built
it('keeps both sets and reports the delete error when the delete is refused', async () => {
   // remove rejects Object.assign(new Error('denied by mapDeletes'), { code: 'GATE_DENIED' }):
   // result { replaced: 0, deleteError: 'GATE_DENIED: denied by mapDeletes', note: AUTO_WALLS_NOTE }
});
it('creates in chunks of 500 and names how far it got when a create fails', ...); // PLACE_FAILED: 500 of 1200
it('passes the region to detection and replaces only earlier auto walls inside it', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/autoPlan.test.js tests/unit/writers.test.js
  tests/unit/autoWalls.test.js`. Expected: FAIL (modules missing).
- [x] **Step 3:** Implement the three files.
- [x] **Step 4: Verify.** `npm test` and `npm run eslint` pass.
- [x] **Step 5: Commit** `feat: auto walls finds, confirms, places and replaces only its own walls`.

### Task 5: Dialog, Walls button and macro API

The owner asked for a confirmation dialog, and the spec runs auto walls from a GM-only button in the Walls controls
and from a macro through the module API. This task builds the dialog, the notice and Foundry wiring, the button and
the API.

**Read first:** `src/auto/autoWalls.js` (Task 4), `src/index.js`, `lang/en.json`, `src/settings.js`;
`FV/client/applications/api/dialog.mjs` (`confirm`, `wait`: `render` and `close` callbacks, `rejectClose`, button
`action` values `yes` and `no`, the `no` button is the default), `FV/client/hooks.mjs` lines 390-412
(`getSceneControlButtons`), `FV/client/canvas/layers/walls.mjs` lines 313-520 (the `walls` control and its tools),
`FV/client/applications/ui/notifications.mjs` (`info` with `permanent`, `remove`), `FV/common/utils/helpers.mjs`
(`escapeHTML`). Invoke `foundry-vtt:foundry-applications` and `foundry-vtt:foundry-hooks`.

**Files:**
- Create: `src/auto/dialog.js`, `src/auto/controls.js`, `tests/unit/dialog.test.js`, `tests/unit/controls.test.js`
- Modify: `src/auto/autoWalls.js` (add `foundryDeps`, `autoWalls`), `src/index.js`, `lang/en.json`,
  `tests/unit/autoWalls.test.js`

**Interfaces:**
- Consumes: `runAutoWalls`, `AutoWallsSummary`, `AutoWallsOptions`, `AutoWallsResult`, `AutoWallsDeps` (Task 4);
  `detectLevelRuns` (Task 1); `foundryWriter` (Task 4); `resolveTarget`, `readWindowStyle`, `MarkupError`.
- Produces:

```js
// src/auto/dialog.js
export const AUTO_WALLS_DIALOG_CLASS = 'wiretap-markup-auto-walls';
export function autoWallsDialogContent(summary: AutoWallsSummary,
   i18n: { format: Function, localize: Function }, escape: (text: string) => string): string;
export async function confirmAutoWalls(summary: AutoWallsSummary, signal?: AbortSignal,
   deps = { DialogV2: foundry.applications.api.DialogV2, i18n: game.i18n, escape: foundry.utils.escapeHTML },
): Promise<boolean>;
// src/auto/controls.js
export const AUTO_WALLS_TOOL = 'autoWalls';
export function addAutoWallsTool(controls: Record<string, object>,
   deps = { isGM: game.user.isGM, run: runAutoWallsFromButton }): void;
export async function runAutoWallsFromButton(
   deps = { autoWalls, warn: (text) => ui.notifications.warn(text), i18n: game.i18n }): Promise<void>;
// src/auto/autoWalls.js
export function foundryDeps(): AutoWallsDeps;
// autoWalls(options) is runAutoWalls(options, foundryDeps())
export function autoWalls(options?: AutoWallsOptions): Promise<AutoWallsResult | null>;
```

**Rules and values:**
- `lang/en.json`, under `WIRETAP_MARKUP.AutoWalls` (exact English):
  `Tool` "Auto walls"; `Title` "Auto walls"; `Working` "Auto walls: finding walls in the map background...";
  `Target` "Scene {scene}, level {level}."; `Place` "{walls} walls will be placed, with {doors} doors and {windows}
  windows."; `Replace` "{replaced} walls from an earlier auto walls run will be replaced."; `Others` "Other walls
  stay as they are."; `Rough` "Auto walls are a rough start: finish them by hand with Foundry's wall tools.";
  `Confirm` "Place walls"; `Cancel` "Cancel"; `Failed` "Auto walls: {message}"; `DeleteFailed` "Auto walls placed
  the new walls but kept the earlier ones: {error}".
- `autoWallsDialogContent`: five `<p>` elements in the order Target, Place, Replace, Others, Rough; the scene and
  level names pass through `escape` before `format`.
- `confirmAutoWalls`: an already aborted `signal` returns false without a dialog. Otherwise
  `deps.DialogV2.confirm({ window: { title: 'WIRETAP_MARKUP.AutoWalls.Title' }, classes: [AUTO_WALLS_DIALOG_CLASS],
  position: { width: 'auto' }, content, yes: { label: 'WIRETAP_MARKUP.AutoWalls.Confirm', icon: 'fa-solid fa-check' },
  no: { label: 'WIRETAP_MARKUP.AutoWalls.Cancel', icon: 'fa-solid fa-xmark' }, rejectClose: false, render })` where
  `render(event, dialog)` closes the dialog when `signal` aborts (listener `{ once: true }`); returns
  `result === true` (Cancel, closing the window and an abort are all false). Width `auto` makes the window size to its
  content; Cancel stays the default button.
- `addAutoWallsTool`: sets `controls.walls.tools[AUTO_WALLS_TOOL]` to `{ name: 'autoWalls', order:
  Object.keys(controls.walls.tools).length + 1, title: 'WIRETAP_MARKUP.AutoWalls.Tool', icon:
  'fa-solid fa-wand-magic-sparkles', button: true, visible: deps.isGM, onChange: () => deps.run() }`.
- `runAutoWallsFromButton`: `result = await deps.autoWalls({})`; a `deleteError` warns with `DeleteFailed`; a
  `MarkupError` warns with `Failed` (`message` is the error message); any other error is rethrown.
- `foundryDeps()`: `isGM: game.user.isGM`, `resolve: resolveTarget`, `detect: detectLevelRuns`, `readWindowStyle`,
  `confirm: confirmAutoWalls`, `notice` (`start`: `ui.notifications.info(game.i18n.localize(
  'WIRETAP_MARKUP.AutoWalls.Working'), { permanent: true })`; `end`: `ui.notifications.remove(handle)`), `paint`: one
  animation frame then one macrotask, so the notice is drawn before synchronous detection holds the page,
  `writer: (target) => foundryWriter(target.scene)`, `document: globalThis.document`, no `signal`.
- `src/index.js`: in the `init` hook, after `registerSettings()`, set
  `game.modules.get(MODULE_ID).api = Object.freeze({ autoWalls })`; add
  `Hooks.on('getSceneControlButtons', (controls) => addAutoWallsTool(controls))`; keep the
  `wiretap.registerTools` hook.

- [x] **Step 1: Write the failing tests:**

```js
// dialog.test.js (fake i18n: format(key, data) returns key + JSON.stringify(data); localize returns the key)
it('lists target, counts, replaced, others and rough start in five paragraphs, names escaped', () => {
   const html = autoWallsDialogContent({ sceneName: '<b>Keep</b>', levelName: 'Floor', walls: 12, doors: 0,
      windows: 0, replaced: 3 }, I18N, (text) => text.replaceAll('<', '&lt;'));
   expect(html.match(/<p>/g)).toHaveLength(5);
   expect(html).toContain('&lt;b>Keep');
   expect(html.indexOf('AutoWalls.Target')).toBeLessThan(html.indexOf('AutoWalls.Rough'));
});
it('confirmAutoWalls passes the title, class, auto width and the two labels and maps yes to true', ...);
it('confirmAutoWalls maps Cancel (false) and a closed window (null) to false', ...);
it('confirmAutoWalls closes the dialog when the signal aborts', ...);   // fake DialogV2 calls render(event, dialog)
it('confirmAutoWalls returns false without a dialog for an aborted signal', ...);
// controls.test.js
it('adds a GM-only button tool after the existing walls tools', () => {
   const controls = { walls: { tools: { select: {}, wall: {} } } };
   addAutoWallsTool(controls, { isGM: true, run: vi.fn() });
   expect(controls.walls.tools.autoWalls).toMatchObject({ name: 'autoWalls', order: 3, button: true, visible: true,
      title: 'WIRETAP_MARKUP.AutoWalls.Tool' });
});
it('hides the tool from a player', ...);                                  // isGM false -> visible false
it('the tool runs auto walls on click', ...);                             // onChange() calls deps.run once
it('the button warns with the refusal text and with a kept-walls delete error', ...);
it('the button rethrows an error that is not a refusal', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/dialog.test.js tests/unit/controls.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement `dialog.js`, `controls.js`, `foundryDeps` and `autoWalls`, the hooks and the texts.
- [x] **Step 4: Verify.** `npm test` and `npm run eslint` pass; `npm run build` and `npm run check:release` pass.
- [x] **Step 5: Commit** `feat: auto walls dialog, Walls-controls button and macro API`.

### Task 6: Agent tool map_auto_walls

The spec replaces `map_draft` with `map_auto_walls`, which always shows the GM the dialog, writes through Wiretap's
`ctx.core` (creates are free; replacing earlier auto walls follows the Map deletes setting) and is called only when the
user asks. This task delivers the tool.

**Read first:** `src/auto/autoWalls.js` (Tasks 4 and 5), `src/auto/writers.js`, `src/tools/mapCommit.js` (tool file
pattern), `src/tools/args.js`, `src/tools/index.js`, `tests/unit/definitionSize.test.js`, `tests/unit/mapView.test.js`
(tool-order test); `W/shared/scripts.js` lines 28-60 (`requires`) and `W/src/bridge/scripts/callTool.js` (the 8 s
default and the `timeoutMs` argument).

**Files:**
- Create: `src/tools/mapAutoWalls.js`, `tests/unit/mapAutoWalls.test.js`
- Modify: `src/tools/index.js` (append `mapAutoWallsTool`), `tests/unit/mapView.test.js` (tool order)

**Interfaces:**
- Consumes: `runAutoWalls`, `foundryDeps`, `AutoWallsResult` (Tasks 4, 5); `coreWriter` (Task 4); `SCENE_ARG`,
  `LEVEL_ARG`.
- Produces:

```js
export const AUTO_WALLS_TIMEOUT_MAX_MS = 600000;
export const mapAutoWallsTool: MarkupTool;
export async function mapAutoWallsHandler(args: { scene?: string, level?: string, region?: number[],
   timeoutMs?: number }, ctx: { core: object, signal: AbortSignal },
   deps = { run: runAutoWalls, base: foundryDeps }): Promise<AutoWallsResult | { cancelled: true }>;
```

**Rules and values:**
- Definition: `name: 'map_auto_walls'`, `version: '1.0.0'`, `requires: 'api'`, `mutates: true`, `description:
  'Only when the user asks for auto walls: finds walls in the level background, shows the GM a confirmation dialog '
  + 'and places rough walls for the GM to finish. Never the start of your own markup.'`; properties `scene`, `level`,
  `region` (`{ type: 'array', minItems: 4, maxItems: 4, items: { type: 'number' } }`), `timeoutMs`
  (`{ type: 'integer', minimum: 1000, maximum: AUTO_WALLS_TIMEOUT_MAX_MS }`); `additionalProperties: false`. No
  `confirm` argument: the agent path always shows the dialog.
- `requires: 'api'`, because Wiretap routes a `dom` tool only to an agent-runner browser, where no GM would see the
  dialog. The handler therefore has no `ctx.dom`; the detection canvas uses the page's `globalThis.document` (from
  `foundryDeps`).
- `timeoutMs`: Wiretap's shared limit argument (without it the call ends after 8 s, before a GM can answer).
- Handler: `result = await deps.run({ sceneId: args.scene, levelId: args.level, region: args.region, confirm: true },
  { ...deps.base(), writer: (target, reason) => coreWriter(ctx.core, target.scene, reason), signal: ctx.signal })`;
  `null` becomes `{ cancelled: true }`.
- `MARKUP_TOOLS` order: `map_view`, `map_edit`, `map_check`, `map_commit`, `map_auto_walls`.

- [ ] **Step 1: Write the failing tests** (`mapAutoWalls.test.js`):

```js
it('runs auto walls with the dialog, the call signal and a ctx.core writer', async () => {
   // fake run records (options, deps); ctx = { core: fakeCore, signal }
   // options equal { sceneId: 'S1', levelId: 'L1', region: [0, 0, 10, 10], confirm: true }; deps.signal is ctx.signal
   // deps.writer(target, 'why').remove([{ uuid: 'Scene.S1.Wall.w1' }]) calls fakeCore.deleteDocuments with
   // { uuids: ['Scene.S1.Wall.w1'], reason: 'why' }
});
it('returns the summary, or { cancelled: true } when the GM cancels', ...);
it('is an api, mutating tool with region and timeoutMs and no confirm argument', () => {
   expect(mapAutoWallsTool.definition).toMatchObject({ name: 'map_auto_walls', requires: 'api', mutates: true });
   expect(Object.keys(mapAutoWallsTool.definition.inputSchema.properties))
      .toEqual(['scene', 'level', 'region', 'timeoutMs']);
   expect(mapAutoWallsTool.definition.inputSchema.properties.timeoutMs)
      .toEqual({ type: 'integer', minimum: 1000, maximum: 600000 });
   expect(mapAutoWallsTool.definition.description).toMatch(/^Only when the user asks for auto walls/);
});
```

  In `mapView.test.js`, the tool-order list gains `map_auto_walls` last. `definitionSize.test.js` then covers the new
  definition (at most 800 bytes) with no change.
- [ ] **Step 2:** Run `npx vitest run tests/unit/mapAutoWalls.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/tools/mapAutoWalls.js` and append it to `MARKUP_TOOLS`.
- [ ] **Step 4: Verify.** `npm test` (`definitionSize`, `guideSkill` and `register` included) and `npm run eslint` pass;
  `npm run build` and `npm run check:release` pass.
- [ ] **Step 5: Commit** `feat: map_auto_walls runs auto walls for an agent when the user asks`.

### Task 7: e2e: button, macro and agent paths

The spec runs auto walls three ways and never lets it touch walls it did not place. This task proves each path in the
live Foundry through the existing e2e harness: the button with Place walls and Cancel, the macro with and without the
dialog, and the agent tool, including a refused delete and `map_commit` keeping auto walls.

**Read first:** `tests/e2e/commit.spec.js` (setup, teardown and helpers), `tests/e2e/tools.spec.js`,
`tests/e2e/scenes.js`, `tests/e2e/worldState.js`, `tests/e2e/mcp.js`, `src/auto/dialog.js`, `src/auto/controls.js`,
`src/auto/autoWalls.js`, `lang/en.json`. Invoke `wiretap:wiretap-build-test`.

**Files:**
- Create: `tests/e2e/walls.js`, `tests/e2e/autoWalls.spec.js`
- Modify: `tests/e2e/commit.spec.js` (import the moved helpers), `tests/e2e/tools.spec.js` (registration test)

**Interfaces:**
- Produces (`tests/e2e/walls.js`, moved from `commit.spec.js` with their JSDoc; `readWalls` rows' `flag` type becomes
  `{ run?: string, opening?: string, source?: string } | undefined`):

```js
export async function viewedScene(page, label: string, extraLevels = 0): Promise<TestScene>;
export async function createHandMadeWalls(page, sceneId: string, count: number, levels: string[]): Promise<void>;
export async function readWalls(page, sceneId: string): Promise<WallRow[]>;
export async function setMapDeletes(page, value: 'allow' | 'ask' | 'deny'): Promise<void>;
```

**Rules and values:**
- `autoWalls.spec.js` setup and teardown copy `commit.spec.js` (the sidecar per file, login, restore then record the
  world state, `enableModules`, `allowedPluginModules` = `wiretap-markup`, `useAgentEndpoint`, Map deletes `allow`,
  the viewed scene before, the MCP client, a poll for `wiretap-markup__map_auto_walls` in the listed tools; teardown
  closes the client, views the earlier scene, deletes the recorded scenes, restores the world state, each in
  `finally`).
- Selectors: the Walls control `#scene-controls button[data-control="walls"]`, the tool
  `#scene-controls button[data-tool="autoWalls"]`, the dialog `.wiretap-markup-auto-walls`, Place walls
  `.wiretap-markup-auto-walls button[data-action="yes"]`, Cancel `.wiretap-markup-auto-walls button[data-action="no"]`.
  The dialog's visibility wait is `{ timeout: POLL_MS }` (1,000 ms). If detection makes the dialog later than that on a
  quiet machine, report it as a defect (`docs/OPEN_BUGS.md`); do not raise the wait.
- The synthetic map (`E2E_MAP_SRC`) gives 7 runs and 1 opening, which the detector cannot classify: every run has
  `doors: 0`, `windows: 0`, `gaps: 1`.
- An auto wall is a `readWalls` row with `flag?.source === 'auto'`.
- The macro call: `page.evaluate((options) => game.modules.get('wiretap-markup').api.autoWalls(options), options)`.
  With the dialog, start the evaluate without awaiting, click, then await it.
- The agent call: `callTool(client, 'wiretap-markup__map_auto_walls', { scene: scene.id, timeoutMs: 60000 })`, started
  without awaiting; click in the page; then await it.

- [ ] **Step 1: Move the helpers** to `tests/e2e/walls.js` and import them in `commit.spec.js`; in `tools.spec.js`'s
  registration test, the listed names contain `wiretap-markup__map_auto_walls` and not `wiretap-markup__map_draft`.
- [ ] **Step 2: Write `tests/e2e/autoWalls.spec.js`** with these tests:

```js
test('the Auto walls button places auto walls after Place walls and keeps a hand-made wall', async ({ page }) => {
   // viewedScene 'Auto Button'; createHandMadeWalls(page, scene.id, 1, [scene.levelId]); click Walls, then the tool;
   // the dialog is visible and contains 'Wiretap Markup E2E Auto Button' and 'Other walls stay as they are.';
   // click Place walls; poll readWalls: auto walls > 0, the hand-made wall present (no flag);
   // every auto wall's c lies within [sceneX, sceneX + 1000] x [sceneY, sceneY + 800]
});
test('Cancel in the button dialog places nothing', ...);              // after Cancel the dialog is gone; 0 walls
test('the macro API without the dialog places walls and a second run replaces only auto walls', async ({ page }) => {
   // one wall from map_edit add + map_commit (flag { run: 'r1' }), one hand-made wall
   // first = autoWalls({ sceneId, confirm: false }): { replaced: 0, doors: 0, windows: 0, gaps: 1 }, placed > 0,
   //   no dialog in the page
   // second = same call: { placed: first.placed, replaced: first.placed }
   // walls: first.placed auto walls, the map_commit wall and the hand-made wall
   // map_commit again with userAsked: true (auto walls count toward its 20-wall ask): it deletes 1 (its own wall);
   // the auto walls count is still first.placed
});
test('the macro API with the dialog returns null on Cancel', ...);    // null; 0 walls
test('map_auto_walls shows the dialog and returns the summary after Place walls', ...);
   // json { replaced: 0, doors: 0, windows: 0, gaps: 1 }, placed > 0 and equal to the auto walls in the scene
test('map_auto_walls returns cancelled on Cancel and writes nothing', ...);   // json { cancelled: true }; 0 walls
test('under Always deny map_auto_walls keeps the earlier auto walls and names the problem', async ({ page }) => {
   // first via the macro with confirm false; setMapDeletes(page, 'deny'); agent call, click Place walls:
   // json { placed: first.placed, replaced: 0 }, deleteError contains 'mapDeletes', note contains 'earlier auto walls';
   // auto walls in the scene: 2 * first.placed
});
```

- [ ] **Step 3: Verify.** With the shared resources free: `npx playwright test` passes every test (the new spec, the
  changed `commit.spec.js` and `tools.spec.js`). Then `npm test`, `npm run eslint`, `npm run build` and
  `npm run check:release` pass.
- [ ] **Step 4: Commit** `test: e2e for auto walls through the button, the macro and map_auto_walls`.

### Task 8: README, PROGRESS, TODO and the codebase skill

The project rules make documentation part of every plan, and the dispatch names the README, `docs/PROGRESS.md`,
`docs/TODO.md` and the `wiretap:wiretap-markup` codebase skill. This task brings them to the current state; the guide
skill was done in Task 2.

**Read first:** every file under `src/auto/`, `src/tools/mapAutoWalls.js`, `src/commit/commit.js`, `lang/en.json`,
`README.md`, `docs/PROGRESS.md`, `docs/TODO.md`, `SK/SKILL.md`, `SK/references/detector.md`,
`W/.claude/CLAUDE.md` lines 183-187.

**Files:**
- Modify: `README.md`, `docs/PROGRESS.md`, `docs/TODO.md`, `SK/SKILL.md`, `W/.claude/CLAUDE.md` (the
  `wiretap:wiretap-markup` Scope line only)
- Create: `SK/references/auto-walls.md`, `SK/references/commit.md`

**Content:**
- `README.md`: the opening paragraph says agents trace with the tools and auto walls gives a GM a rough start; the
  tools list drops `map_draft` and adds `map_auto_walls` (arguments `region`, `timeoutMs` 1,000 to 600,000; result
  `{ placed, replaced, doors, windows, gaps }` plus `deleteError` and `note`, or `{ cancelled: true }`; only when the
  user asks). A new section "Auto walls": the GM-only Walls-controls button; the macro
  `await game.modules.get('wiretap-markup').api.autoWalls({ sceneId, levelId, region, confirm })` with each option and
  the result or `null`; the dialog; openings left as gaps; the flag `flags['wiretap-markup'].source = 'auto'`; a second
  run replaces only earlier auto walls of the level (inside `region` when given); `map_commit` treats auto walls as
  hand-made walls. Permissions: the button and macro write as the GM directly; the agent tool's replacement falls
  under Map deletes. Limits: detection is best on plain high-contrast maps; doors and windows are not detected.
- `docs/PROGRESS.md`: a new section "Auto walls" after M1: the owner's ruling (words in `user-words.md`,
  2026-12-03 evening and 2026-12-04), what shipped, `map_draft` removed, and the test counts from a fresh run
  (`npm test` files and tests; `npx playwright test` tests).
- `docs/TODO.md`: delete the "Pending the owner" section; rename "map_view and map_draft" to "map_view and the
  background"; delete "`spacePx` in the draft handler has no unit test" (Task 1 tests it).
- Codebase skill: description names `map_auto_walls`, the auto walls button and macro API instead of `map_draft`; the
  file map adds `src/auto/`; the tools section replaces `map_draft` with `map_auto_walls`; the draft model loses
  `source` and `confidence`; the e2e list adds `autoWalls.spec.js` and `walls.js`. Move the whole "Commit" section to
  `references/commit.md` (with the `source` option and the auto-wall rule of `levelWalls`) and write
  `references/auto-walls.md` (the `runAutoWalls` order, the region rules, the writers, the dialog and texts, the
  button, the API, the agent tool's `requires: 'api'` and `timeoutMs` reasons); `SKILL.md` keeps one routing line for
  each. Every line at most 120 characters; `SKILL.md` under 20,000 characters.
- `W/.claude/CLAUDE.md` Scope line: `map_view`, `map_edit`, `map_check`, `map_commit`, `map_auto_walls`, the auto
  walls button and macro, the wall detector, the draft model, the commit walls, its guide skill and e2e harness (two
  lines, each at most 120 characters).

- [ ] **Step 1:** With the shared resources free, run `npm test` and `npx playwright test`; note the counts.
- [ ] **Step 2:** Write the files above.
- [ ] **Step 3: Verify.** `(Get-Content -Raw SK/SKILL.md).Length` prints a number below 20000; no line of the three
  skill files is over 120 characters (PowerShell: `Get-Content <file> | Where-Object { $_.Length -gt 120 }` prints
  nothing for each); `rg -n "map_draft" README.md docs/TODO.md SK W/.claude/CLAUDE.md` prints nothing; every tool name,
  argument, code and text in the README and the skill matches `src/` and `lang/en.json`; `npm test` (line width
  included) and `npm run eslint` pass.
- [ ] **Step 4: Commit** in `R`: `docs: README, progress and TODO for auto walls`. Commit the one line in `W` (Wiretap's
  own `main`, as the earlier skills-table row was) with `docs: the wiretap-markup skill row names map_auto_walls`. The
  plugin files are outside both repositories.

---

## Self-review

- Spec coverage: the function and its order (Task 4); detection on the viewed scene and initial level by default
  (Tasks 1, 4); wall-field table and windows by the setting (Tasks 3, 4); openings as gaps (Task 4); the `source`
  flag and replacing only auto walls, `map_commit` treating them as hand-made (Tasks 3, 4, 7); the dialog content,
  buttons and content-sized window (Task 5); the GM-only button with a working notice (Task 5); the macro API with
  `confirm: false` and `null` on cancel (Task 5); `map_auto_walls` replacing `map_draft`, always with the dialog,
  writing through `ctx.core` (Task 6); removing the stored draft (Task 1); the guide skill (Task 2); e2e for the
  three paths (Task 7); docs and the codebase skill (Task 8). Non-goals (preview layer, edit window, grids, lights,
  answer keys) have no task.
- Types: `Region`, `Draft` (no `source`), `AutoWallsOptions`, `AutoWallsSummary`, `AutoWallsResult`,
  `AutoWallsDeps`, `AutoWallsPlan`, `WallWriter` are defined once (Tasks 1 and 4) and used with the same names in
  Tasks 5-7.
