# Wiretap Markup backlog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close every open backlog item of Wiretap Markup: exact `map_commit` counts after a failed delete, a
`map_check` exemption that no longer leaves a hairpin hole, the small kept items, LF line endings, the measured
detector cost and the stale entries, so `docs/TODO.md` ends holding only the three owner decisions.

**Architecture:** `commitDraft` reads its deleted and kept counts from the live scene after the delete loop instead of
adding chunk lengths. `blockDraft` gives each left-open opening an arc band on its own run, and `blockSegment` takes a
skip predicate instead of a `Set`, so only the part of the run near the opening leaves its middle cell open. The rest
is local: one HEAD request after a failed decode, tool literals that carry their handler, shared pad helpers in
`thin.js`, index and box prefilters in the `map_check` scans, a Node floor, `.gitattributes`, and tests.

**Tech Stack:** Plain JavaScript (ES modules) in the GM's browser, no runtime dependency; vitest 4 (`tests/unit`,
alias `~/` to `src/`), Playwright 1.60 headless e2e against the live Foundry v14 and Wiretap's e2e sidecar; Vite 8.

**Spec:** `docs/specs/2026-12-20-markup-backlog-design.md` (approved). The owner's own words for this run:
`C:/Users/emper/.claude/work/dispatcher-mode/user-words.md` (reviewers receive both). The owner is away and delegated
design, plans and the calls on technical questions ("pick the best long term solution").

**Test order (project testing rule).** New behaviour is run once end to end before its tests are written, and the
output is saved under `debug/dumps/` for the owner to see on return. So Tasks 2 to 4 build the three behaviour changes
(counts, opening band, background texts) with only the existing tests kept green, Task 5 runs all three once against
the live Foundry, and Task 6 writes their tests and proves each fails on the product files of the commit before Task 2
(`BASE`). Refactors and coverage-only items (Tasks 7 to 10) write their tests first; those tests are "gap" tests that
pass on the current code and guard the refactor. Task 1 takes the design's readings first, with no verdict.

## Controller rulings (2026-12-20)

- The opening band wraps on any run whose first and last points are within the weld tolerance the draft model already
  uses to join wall ends, not only on runs whose ends are exactly equal; Task 3 adds a test with ends that nearly meet.
  An open room must never be reported as sealed.

## Global Constraints

Every task's requirements include these.

- Repository `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup`, on the branch that is checked out
  (do not switch branches). Use absolute paths in commands. Change nothing in the Wiretap repository
  (`../wiretap`): it is edited elsewhere, and `src/` here imports nothing from it (handlers use only `ctx.core` and
  `ctx.signal`).
- Load `wiretap:wiretap-markup` (and read the `references/*.md` file it names for the folder you touch) before
  reading code: it describes the current code and nothing loads it by path.
- 120-column wrap. Multi-line `{}` for every conditional scope. Objects with more than one property and arrays with
  more than one entry are multi-line.
- Every variable is typed (JSDoc `@type`) with a one-line comment; locals inside test bodies are exempt, test helpers
  are not. Every function has a JSDoc block with purpose, typed params and typed return.
- Comments state what the code does or why, in the present tense; no history, no task, plan or spec references.
- No backwards compatibility: nothing is published (`module.json` 0.1.0), so rename or reshape freely; no aliases.
- No permanent file deletion anywhere: remove a file only through the recycle bin (`trash` with forward-slash paths,
  then check the path is gone). `tests/unit/noPermanentDelete.test.js` scans for the banned calls.
- In a subagent, Bash commands with `grep`, `egrep`, `fgrep`, `sed` or a heredoc are blocked: use the Grep tool,
  Read with offset and limit, PowerShell `Select-String`, and Write then run a file.
- Tests: `npx vitest run <files>` for the touched test files plus the tests that read changed code (each task names
  them). Lint: `npx eslint src tests scripts` (the repository has no `server/` or `shared/`; never lint `.` with
  scratch folders present). There is no typecheck script.
- No test asserts on a wall-clock duration (`tests/unit/noWallClockBounds.test.js`). E2E waits inside a loaded page
  are at most 1000 ms (`POLL_MS`); exempt: boot, login, reload, build and scene canvas draws. Test data is synthetic.
- The live Foundry on port 30000 and the sidecar ports 31416-31419 are a one-at-a-time resource: free only when
  `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State Listen` returns nothing and no other e2e run
  (Wiretap's, titan's or this module's) is active. The e2e global setup also builds Wiretap's `dist/`, so no Wiretap
  build may be running either.
- No test code in shipping builds, no dynamic imports. Debug and scratch output goes to `debug/dumps/` (gitignored,
  not linted); scratch scripts are recycled with `trash` when their task ends, their output dumps are kept.
- The guide files stay at most 8,000 UTF-8 bytes as `read_skill` serves them (`tests/unit/guideSkill.test.js`).
- Commit each task once its checks pass, with the task's message, ending with the two lines
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum`. Do not push.
- Spec anti-goals: no count that parses Wiretap's error text or assumes a chunk was all-or-nothing; no `map_check`
  row change on a draft without the hairpin case (every existing check test passes unchanged); no kept benchmark
  script, test-only switch or override; no new error code or guide sentence where the agent's next step is the same.

## Review Focus

The five inputs the spec implies but its own test list does not pin, most likely to bite first. Each has a test in the
task named.

- A failed delete with `removeOtherWalls` true that removed own and hand-made walls before throwing: both kinds count
  as deleted, none as kept (Task 6, "counts hand-made walls a failed delete removed").
- A left-open opening whose middle lies off the scene rectangle (agents draw past it): `cellAt` gives -1, no cell
  matches, and no row changes (Task 6, "an opening whose middle lies off the scene rectangle changes no row").
- A background path with a space and a query string: the HEAD request goes to the path exactly as stored, with method
  `HEAD`, and the text names that path (Task 6, "sends one HEAD request to the stored path").
- Zero-length runs (two equal points) and one-segment runs among the drafts the scans see: the end index and box
  prefilter give the oracle's flags (Task 7, the generator of "loose and unhosted rows equal a brute-force oracle").
- One-pixel-wide and one-by-one masks through `padMask` and `unpadMask` (Task 8, "padMask and unpadMask round-trip
  thin and tiny masks").

## File Structure

- Modify `src/commit/commit.js`: scene-read counts, `countRemaining`, `DELETE_NOTE`; imports
  `OTHER_WALLS_ASK_LIMIT` from `src/constants.js` (Task 11).
- Modify `src/check/checks.js` (`blockDraft`, `runChecks`, `findEnds`) and `src/check/raster.js` (`blockSegment`
  predicate, `components` neighbours).
- Modify `src/scene/background.js` (`loadImage` texts), `src/detect/thin.js` (`padMask`, `unpadMask`),
  `src/detect/trace.js` (comment), `src/detect/ink.js` (JSDoc), `src/commit/wallData.js` (rename),
  `src/tools/{mapAutoWalls,mapCheck,mapCommit,mapEdit,mapView}.js` (literals), `src/constants.js`.
- Create `tests/unit/background.test.js`, `tests/helpers/mask.js`, `.gitattributes`.
- Modify tests: `commit.test.js`, `checks.test.js`, `raster.test.js`, `ink.test.js`, `morphology.test.js`,
  `thin.test.js`, `trace.test.js`, `mapEdit.test.js`, `register.test.js`, `wallData.test.js`, `png.test.js`,
  `guideSkill.test.js` (all under `tests/unit/`), `tests/helpers/png.js`, `tests/e2e/commit.spec.js`.
- Modify `package.json` (`engines`), `README.md`, `skills/wiretap-markup/reference.md`, `docs/TODO.md`,
  `docs/PROGRESS.md`, `docs/CLOSED_BUGS.md`; skill files under
  `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-markup/` (outside the repository).
- Scratch (gitignored, recycled by the task that made it): `debug/dumps/detector-cost.mjs`,
  `debug/dumps/backlog-live/`. Kept dumps: `debug/dumps/markup-backlog-readings.md`,
  `debug/dumps/markup-backlog-live.json`.

---

### Task 1: Readings before the build

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/detector.md`,
`references/tests.md`).

The owner asked for every open backlog item of Wiretap Markup to be closed and the module made release ready (spec
`docs/specs/2026-12-20-markup-backlog-design.md`). This task takes the readings the spec puts first: three facts it
marks "Unverified" or "inferred", measured before anything is built on them. It records numbers only; the verdicts are
applied by later tasks, so give none here.

**Files:**
- Create (scratch, recycled at the end): `debug/dumps/detector-cost.mjs`
- Create (kept): `debug/dumps/markup-backlog-readings.md`

**Interfaces:**
- Produces: `debug/dumps/markup-backlog-readings.md` with three sections, "zlib.crc32", "Approval grant" and
  "Detector cost", read by Tasks 10, 11 and 13.

- [ ] **Step 1: Read the Node versions that have `zlib.crc32`**

Fetch `https://nodejs.org/api/zlib.html` and read the "Added in" line of `zlib.crc32(data[, value])`. Write the
versions and the URL under "zlib.crc32", and whether every version in `^20.19.0 || ^22.12.0 || >=24.0.0` has it
(expected from the spec: added in 22.2.0 and 20.15.0, so yes).

- [ ] **Step 2: Read the bound of an "Approve for this turn" grant**

Read, without editing, `../wiretap/src/bridge/approvals/grants.js`, `../wiretap/src/bridge/approvals/callApproval.js`
near line 221 and `TURN_GRANT_MS` in `../wiretap/shared/writePermissions.js`. Expected (read while planning): a grant
covers the approved need keys for one MCP session's connection key until `now() + TURN_GRANT_MS` (300000 ms), so a
second call from the same MCP client within five minutes needs no window, and another MCP client's call still does.
Write what the code says under "Approval grant", with file and line.

- [ ] **Step 3: Measure the detector cost**

`src/detect/` uses only relative imports, so a plain Node script runs it. Write `debug/dumps/detector-cost.mjs`:

- the image: `blankImage(2048, 2048)` from `tests/helpers/syntheticImage.js` (2,048 is `DETECT_WORK_MAX_SIDE` in
  `src/auto/detectWalls.js`), with a 16 by 16 grid of 128-pixel rooms drawn by `drawThickLine` at thickness 4, a
  24-pixel door gap in each room's top and left wall, then `addNoise(image, 8, 1)`; `spacePx` 32;
- three runs; each run times the whole `detectRuns(image, 32)` call (`src/detect/detect.js`) with
  `performance.now()`, and then each stage by calling the stage functions in the order and with the arguments
  `detectRuns` uses (ink mask, `clearBorder`, `closeMask` plus `openMask`, `removeSmallComponents`, `thin`,
  `pruneSpurs`, `traceSkeleton` plus `simplifyPolyline`, segments and frame drop, `mergeCollinear` plus `weldEnds`,
  `rateRuns`);
- it prints the median of the three runs for the whole call and for each stage, in ms, and the run count found.

Run it with nothing else heavy running (no e2e, no build): `node debug/dumps/detector-cost.mjs`. Write the medians,
the machine's `node --version` and the time (`date` in the same command) under "Detector cost".

- [ ] **Step 4: Recycle the script**

Run: `trash C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup/debug/dumps/detector-cost.mjs`, then
`Test-Path` on it. Expected: `False`. The readings file stays. No commit (`debug/` is gitignored).

- [ ] **Step 5: Report** the three readings as written, with no verdict.

---

### Task 2: Exact counts after a failed delete

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/commit.md`).

The owner asked for the backlog closed. This task delivers the spec's "Bug: exact counts after a failed delete": today
`commitDraft` adds a chunk's length to `deleted` only when its delete call resolves, but Wiretap deletes one call's
walls and then its regions, so a call can remove walls and then throw; those walls are reported as kept. Foundry's
client removes each deleted document from the scene's embedded collection before the delete call resolves (read in
`client/data/client-backend.mjs`), so after the loop, finished or not, a doomed document whose id is gone from
`scene.walls` or `scene.regions` was deleted. One rule serves success and failure. No new tests here: Task 5 runs
the change live first (project testing rule) and Task 6 writes them.

**Files:**
- Modify: `src/commit/commit.js` (`DELETE_NOTE` near line 35; the delete loop and the five count lines at the end of
  `commitDraft`)
- Modify: `tests/unit/commit.test.js` (`makeCore` near line 178 and the success-path tests that need it)
- Modify: `skills/wiretap-markup/reference.md` (the `note` sentence near line 90)

**Interfaces:**
- Produces, in `src/commit/commit.js` (not exported):

  ```js
  /** @returns {number} The number of documents whose id is in presentIds. */
  function countRemaining(documents, presentIds) // documents: {id: string}[], presentIds: Set<string>
  ```

- Produces, in `tests/unit/commit.test.js`: `makeCore(fail)` accepts `fail.removeFrom` (a fake scene); its
  `deleteDocuments` then splices every document whose `uuid` is in `input.uuids` out of `removeFrom.walls` and
  `removeFrom.regions` (arrays) before resolving. With `failDelete` it removes nothing.

- [ ] **Step 1: Change the counts in `commitDraft`**

- Keep the delete loop and its `progress` lines (`delete <done>/<total>` per finished chunk); the running count
  becomes a local `done` used only for those lines.
- After the `try`/`catch`, build one `Set` of the ids in `[...target.scene.walls]` and `[...target.scene.regions]`
  (iteration works on Foundry collections and on the fakes' arrays). Then, with `countRemaining`:
  - `keptModule` = own walls still present; `regionsDeleted` = own regions gone; `keptRegions` = own regions still
    present;
  - `keptOther` = `other` walls still present when `removeOtherWalls`, else `other.length` (a wall the GM removed by
    hand meanwhile is not the commit's to report);
  - `deleted` = own walls gone, plus `other` walls gone when `removeOtherWalls`.
- Delete the five arithmetic lines. `own`, `other` and `ownRegions` were listed before the creates, so the commit's
  new documents are never counted.
- `DELETE_NOTE` becomes exactly: `'A failed delete may already have removed some of the old walls and regions; the
  counts are read from the scene after the failure. Call map_commit again once the user allows it.'` (keeps the "may
  ... some" wording `oldKeptClaims` pins). Its `@type` comment says the counts come from the scene.

- [ ] **Step 2: Give the fake core `removeFrom` and use it where the scene must reflect the delete**

Add `removeFrom` to `makeCore` as in Interfaces (update its JSDoc). Run `npx vitest run tests/unit/commit.test.js`.
Each test that now fails only because the fake scene still holds the documents it deleted gets
`makeCore({ removeFrom: scene })` (or `removeFrom` added beside its existing options). Change no expected value. Any
other failure: stop and report it by name.

- [ ] **Step 3: Match the guide sentence**

In `skills/wiretap-markup/reference.md`, the `note` sentence says a failed delete may already have removed some old
walls and regions and that the counts are read from the scene after the failure (in place of "cover only the delete
chunks that finished"). Keep the rest of the paragraph.

- [ ] **Step 4: Verify**

Run:
```bash
npx vitest run tests/unit/commit.test.js tests/unit/guideSkill.test.js tests/unit/mapAutoWalls.test.js \
  tests/unit/autoWalls.test.js
```
Expected: every test passes. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/commit/commit.js tests/unit/commit.test.js skills/wiretap-markup/reference.md
git commit -m "fix: read map_commit's deleted and kept counts from the scene" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 3: A left-open opening's exemption covers only its own run near it

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/checks.md`).

The owner asked for the backlog closed. This task delivers the spec's "Bug: left-open opening exemption". Today
`blockDraft` collects the middle cell of every left-open opening of a run into one `keepOpen` set and every stretch of
that run skips those cells, so a far part of the same run that crosses the cell (a hairpin or a stub) leaves a one-cell
hole and a room can read as open. The fix keeps every drawn segment as it is and skips a middle cell only for the part
of the run within an arc band around its opening. Splitting stretches at the band edges was rejected: Bresenham from A
to M plus M to B is not the cell set of A to B, so rows would shift near every left-open opening. No new tests here:
Task 5 runs the change live and Task 6 writes them; every existing check test must pass unchanged (spec anti-goal).

**Files:**
- Modify: `src/check/raster.js` (`blockSegment` near line 84)
- Modify: `src/check/checks.js` (`blockDraft` and its doc comment)

**Interfaces:**
- Produces, in `src/check/raster.js`:

  ```js
  export function blockSegment(raster, x0, y0, x1, y1, keepOpen)
  // keepOpen?: (index: number, column: number, row: number) => boolean
  ```

  A cell is skipped when `keepOpen` returns true. Callers: `blockDraft` and `tests/unit/raster.test.js` (passes none).

- Produces, inside `blockDraft`: an exemption `{ cell: number, from: number, to: number }` per left-open opening
  (kind not in `blockingKinds`): `middle = (opening.from + opening.to) / 2`,
  `reach = (opening.to - opening.from) / 2 + 2 * raster.cell`, `cell` = `cellAt` of the middle point (as today),
  `from = middle - reach`, `to = middle + reach`.

- [ ] **Step 1: Change `blockSegment` to take a predicate**

Replace `!keepOpen?.has(index)` with `!keepOpen?.(index, column, row)`; update the JSDoc param type and the sentence
that names `keepOpen`.

- [ ] **Step 2: Build the exemptions and pass one predicate per segment in `blockDraft`**

- `blockPiece` draws the same segments as today (same `slicePolyline` stretches and cursor walk). It also knows the
  stretch's start offset, so each segment's start offset is the stretch start plus the lengths of the segments before
  it.
- For each segment it passes a predicate that returns true only when `index` is the `cell` of an exemption of this
  run and the arc offset of that cell's centre projected on the segment (the segment's start offset plus the
  projection length clamped to 0 and the segment length) lies in the exemption's band.
- On a closed run (first point equal to the last, as `src/detect/trace.js` traces loops) the band wraps: an offset is
  in the band when `min(d, length - d) <= reach` with `d = |offset - middle| mod length` and `length` the run length.
  On an open run the test is `from <= offset <= to`.
- The doc comment of `blockDraft` states the rule: the middle cell of a left-open opening is left unblocked only by the
  part of its own run within `reach` of the opening (half the opening plus two raster cells, which covers the Bresenham
  end cells of the neighbouring stretches; a cell diagonal is about 1.41 cells); another run, or a far part of the same
  run, still blocks it. Remove the comment text the new code contradicts.

- [ ] **Step 3: Verify**

Run:
```bash
npx vitest run tests/unit/checks.test.js tests/unit/raster.test.js tests/unit/mapCheck.test.js \
  tests/unit/levelChecks.test.js
```
Expected: every test passes with no test changed (the two "a door narrower than two raster cells" tests pin that the
near case still leaves a gap). Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add src/check/raster.js src/check/checks.js
git commit -m "fix: limit a left-open opening's exemption to its own run near it" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 4: Say whether a background is missing or undecodable

**Agent:** `wiretap:foundry-module-dev`. **Load first:** `wiretap:wiretap-markup` (`references/auto-walls.md`).

The owner asked for the backlog closed. This task delivers the spec's "Background decode text": `loadImage` gives one
text for any decode failure. The code stays `BACKGROUND_UNREADABLE` (the agent's next step, telling the GM to fix the
background, is the same), but the text tells the GM whether the file is missing or corrupt. No new tests here: Task 5
runs the change live and Task 6 writes them.

**Files:**
- Modify: `src/scene/background.js` (`loadImage`)

**Interfaces:**
- Unchanged signature: `export async function loadImage(document, src) // Promise<HTMLImageElement>`. It uses
  `document.defaultView.fetch` (the window it already uses for `Image`, so a test fakes both on one object; no new
  parameter).

- [ ] **Step 1: On a rejected `decode()`, send one HEAD request and pick the text**

Call `document.defaultView.fetch(src, { method: 'HEAD' })` once. Throw `MarkupError('BACKGROUND_UNREADABLE', text)`
with `text` exactly:
- response not `ok`: `The background image is missing (HTTP <status>): <src>`
- response `ok`: `The background image could not be decoded: <src>`
- fetch rejected: `The background image could not be loaded: <src>`

Update the JSDoc (`@throws` names the three cases). No guide change.

- [ ] **Step 2: Verify**

Run: `npx vitest run tests/unit/autoWalls.test.js tests/unit/mapAutoWalls.test.js tests/unit/detectWalls.test.js`
Expected: every test passes. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 3: Commit**

```bash
git add src/scene/background.js
git commit -m "feat: say whether a background image is missing or undecodable" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 5: One live run of the three changes

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/tests.md`,
`references/commit.md`, `references/checks.md`), `wiretap:wiretap-build-test`.

The owner asked for the backlog closed, and the project testing rule runs new behaviour once end to end before its
tests are written; the owner is away, so the output is saved and shown on return. The previous three tasks changed
`map_commit`'s counts (read from the scene after the delete loop), `map_check`'s left-open exemption (an arc band on
its own run) and the background texts (missing with HTTP status, undecodable, or not loaded). This task runs each once
through the real MCP path against the live Foundry and records what happened. It records; it does not judge, except
that a result unlike the expectation below is reported plainly.

**Files:**
- Create (scratch, recycled at the end): `debug/dumps/backlog-live/live.spec.js`,
  `debug/dumps/backlog-live/playwright.config.mjs`, `test/state/not-an-image.png`
- Create (kept): `debug/dumps/markup-backlog-live.json`

- [ ] **Step 1: Check the shared resources are free**

Run: `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State Listen`. Expected: nothing, and no
Wiretap, titan or Markup e2e run or Wiretap build in progress. If busy, wait; do not stop another run.

- [ ] **Step 2: Write the scratch config and spec**

`playwright.config.mjs` spreads the repository's `playwright.config.mjs` and sets `testDir` to its own folder and
`globalSetup`, `globalTeardown` and the `webServer.command` path to absolute paths of the repository's files.
`live.spec.js` copies the set-up of `tests/e2e/commit.spec.js` (sidecar, MCP client, login, world-state record and
restore, module enable, settings) and holds three tests that write one JSON object each into
`debug/dumps/markup-backlog-live.json` (`{ counts, hairpin, background }`):

1. `counts`: a scene from `viewedScene(page, 'Live counts', 1)` (two levels); `map_edit` adds two runs and one
   `link` op between the two levels (as `tests/e2e/multilevel.spec.js` does); a first `map_commit`; then in the page
   `Hooks.on('preDeleteRegion', () => false)` (its id kept on `window` and removed with `Hooks.off` in a
   `finally`); a second `map_commit`. Record the second result (`deleted`, `keptModule`, `regionsDeleted`,
   `keptRegions`, `deleteError`, `note`, `progress`) and the walls and regions left (`readWalls`, `readRegions`).
   Expected: `deleted` equals the first commit's `created`, `keptModule` 0, `keptRegions` 1, `deleteError` set.
2. `hairpin`: a scene from `viewedScene(page, 'Live hairpin')`; `map_edit` builds the hairpin draft of Task 6 Step 2
   (coordinates scaled by the scene's grid size over 100 and offset by `sceneX`, `sceneY`; the `gap` opening given by
   its two end points as the guide's `opening` op takes them); `map_check`. Record its `issues` and `counts`.
   Expected: one `sealed` row.
3. `background`: a scene from `viewedScene(page, 'Live background')`; set its level's `background.src` to
   `modules/wiretap-markup/test/state/missing-map.png` (no such file), call `wiretap-markup__map_auto_walls` as
   `tests/e2e/autoWalls.spec.js` does, record the text; write `test/state/not-an-image.png` holding the text
   `not an image`, point the background at `modules/wiretap-markup/test/state/not-an-image.png`, call again, record.
   Expected: `BACKGROUND_UNREADABLE: The background image is missing (HTTP 404): ...`, then
   `BACKGROUND_UNREADABLE: The background image could not be decoded: ...`. Change only the background field
   (malformed create data on the shared world has stopped it booting before); the scenes are swept by prefix.

- [ ] **Step 3: Run it**

Run: `npx playwright test --config debug/dumps/backlog-live/playwright.config.mjs`
Expected: the run ends and `debug/dumps/markup-backlog-live.json` holds the three objects. A failing assertion is not
needed: the spec writes what it saw, and you compare it to the expectations above.

- [ ] **Step 4: Recycle the scratch files and check the world**

`trash` the folder `debug/dumps/backlog-live` and `test/state/not-an-image.png` (forward-slash paths), then
`Test-Path` on each. Expected: `False`. Confirm `test/state/world-state.json` shows the world restored (the
harness's restore ran). No commit.

- [ ] **Step 5: Report** the JSON, and each place it differs from the expectations.

---

### Task 6: Tests of the three changes, each failing on the old code

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/commit.md`,
`references/checks.md`, `references/tests.md`).

The owner asked for the backlog closed. Three behaviour changes are built and were run live: `commitDraft` reads its
counts from the scene after the delete loop (`src/commit/commit.js`; the fake core in `tests/unit/commit.test.js`
takes `makeCore({ removeFrom: scene })` to splice deleted documents out of the fake scene); `blockDraft` exempts a
left-open opening's middle cell only for its own run within `reach = half the opening + 2 cells` of arc length, with
the band wrapping on a closed run (`src/check/checks.js`, `blockSegment` in `src/check/raster.js` takes a predicate);
`loadImage` sends one HEAD request after a failed decode and picks one of three texts (`src/scene/background.js`).
This task writes their tests and proves each new behaviour test fails on the product files before the changes.

**Files:**
- Modify: `tests/unit/commit.test.js`, `tests/unit/checks.test.js`
- Create: `tests/unit/background.test.js`

- [ ] **Step 1: Add to `tests/unit/commit.test.js`** (describe `commitDraft with level links and shared walls`)

Each custom `deleteDocuments` splices what it names from the fake scene and then throws
`Object.assign(new Error('...'), { code: 'WRITE_NOT_APPLIED' })`, as the existing test near line 875 throws.

```js
it('counts the walls a failed delete removed before it stopped as deleted', async () => {
   // scene: makeWall('a', true) and makeRegion('R1', 'L1'); delete splices wall 'a', then throws
   expect(result).toMatchObject({ deleted: 1, keptModule: 0, regionsDeleted: 0, keptRegions: 1 });
});
it('counts every wall of a second chunk that stopped after removing its wall', async () => {
   // 501 own walls; the first call removes its 500 (removeFrom), the second removes its one wall, then throws
   expect(result.deleted).toBe(501);
   expect(core.calls.filter((c) => c.type === 'delete')).toHaveLength(2);
});
it('counts hand-made walls a failed delete removed', async () => {
   // one own wall, two hand-made walls on L1, one own region; removeOtherWalls and userAsked true;
   // the delete splices the three walls, then throws
   expect(result).toMatchObject({ deleted: 3, keptModule: 0, keptOther: 0, regionsDeleted: 0, keptRegions: 1 });
});
```

The existing "a refused delete keeps old walls and regions ..." test gets `removeFrom: scene` beside
`failDelete: true`; its expectations stay (every count kept).

- [ ] **Step 2: Add to `tests/unit/checks.test.js`**

Use a local target `{ rect: { x: 0, y: 0, width: 1000, height: 1000 }, gridSize: 100 }` (raster cell 25) and the
file's `wall` and `draftOf` helpers. Proposed coordinates (confirm in Step 4 that the hairpin test fails on `BASE`;
if not, move the stub and keep the rules: the opening longer than three cells, the crossing over `reach` of arc away
from the wall stretch):

- hairpin room: `r2` 200,200 to 600,200; `r3` 600,200 to 600,600; `r4` 600,600 to 200,600; `r1` 200,600 →
  200,200 → 200,100 → 100,100 → 100,400 → 300,400 with a `gap` opening `{ id: 'o1', from: 940, to: 1060 }` (its
  middle, offset 1000, is 200,400, the left-wall cell the stub crosses; the left wall passes it at offset 200).
- seam loop: one closed run `r1` 200,200 → 600,200 → 600,600 → 200,600 → 200,200 with a `gap` opening
  `{ id: 'o1', from: 5, to: 15 }`.
- off-rectangle: the hairpin room without the stub (`r1` ending at 200,200) plus a run `r5` from 500,500 to
  1200,500 with a `gap` `{ id: 'o5', from: 640, to: 660 }` (middle at x 1150, off the 1000-wide rectangle).

```js
it('a far part of the same run still blocks the middle cell of its left-open opening', () => {
   expect(runChecks(hairpin, target100, context).counts.sealed).toBe(1);
});
it('a narrow gap next to the seam of a closed run still opens the room', () => {
   expect(runChecks(seamLoop, target100, context).counts.sealed).toBe(0);
});
it('an opening whose middle lies off the scene rectangle changes no row', () => {
   expect(runChecks(offRect, target100, context).issues).toEqual(runChecks(offRectNoGap, target100, context).issues);
});
```

- [ ] **Step 3: Create `tests/unit/background.test.js`**

A fake document `{ defaultView: { Image, fetch } }` whose `Image` instances' `decode` rejects, and a `fetch` spy.

```js
it('names a missing file with its HTTP status', async () => {
   // fetch resolves { ok: false, status: 404 }
   await expect(loadImage(doc, 'maps/a.webp')).rejects.toMatchObject({ code: 'BACKGROUND_UNREADABLE' });
   // message: 'BACKGROUND_UNREADABLE: The background image is missing (HTTP 404): maps/a.webp'
});
it('names a file that is there but does not decode', async () => {
   // fetch resolves { ok: true }; message ends 'could not be decoded: maps/a.webp'
});
it('keeps the load text when the HEAD request fails', async () => {
   // fetch rejects; message: 'BACKGROUND_UNREADABLE: The background image could not be loaded: maps/a.webp'
});
it('sends one HEAD request to the stored path', async () => {
   // src 'worlds/w/My Map.webp?v=2'
   expect(fetch).toHaveBeenCalledTimes(1);
   expect(fetch).toHaveBeenCalledWith('worlds/w/My Map.webp?v=2', { method: 'HEAD' });
});
```

`MarkupError` carries `code`; read `src/errors.js` for the property names and assert the full message with
`toThrow` on the exact text above.

- [ ] **Step 4: Run, then show the new tests fail without the changes**

Run: `npx vitest run tests/unit/commit.test.js tests/unit/checks.test.js tests/unit/background.test.js`
Expected: PASS. Then, in Git Bash:

```bash
BASE=$(git log --format=%H -1 --grep="^fix: read map_commit's deleted and kept counts")~1
git restore --source="$BASE" --worktree -- src/commit/commit.js src/check/checks.js src/check/raster.js \
  src/scene/background.js
npx vitest run tests/unit/commit.test.js tests/unit/checks.test.js tests/unit/background.test.js
git restore --source=HEAD --worktree -- src/commit/commit.js src/check/checks.js src/check/raster.js \
  src/scene/background.js
git status --short src
```

Expected on `BASE`: these new tests fail: the three commit tests, the hairpin test, "names a missing file ...",
"names a file that is there ..." and "sends one HEAD request ...". These pass on `BASE` and are guards, as the spec
allows for the band and refusal cases: the seam-loop and off-rectangle tests, "keeps the load text ...", the
refused-delete test. Older tests may fail on `BASE` only where they use `removeFrom` with the new counts; name them.
`git status` prints nothing for `src`. Report the failing test names.

- [ ] **Step 5: Lint and commit**

Run: `npx eslint src tests scripts`. Expected: exit 0.

```bash
git add tests/unit/commit.test.js tests/unit/checks.test.js tests/unit/background.test.js
git commit -m "test: cover the scene counts, the opening band and the background texts" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 7: map_check scans behind oracle tests

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/checks.md`).

The owner asked for the backlog closed. This task delivers the spec's behaviour-preserving "`map_check` scans" item and
the missing check tests. The gap tests come first and pass on the current code; then the scans change and the tests
must still pass, so they prove nothing moved.

**Files:**
- Modify: `tests/unit/checks.test.js`, `tests/unit/raster.test.js`
- Modify: `src/check/checks.js` (`runChecks`, `findEnds`), `src/check/raster.js` (`components`)

- [ ] **Step 1: Write the gap tests in `tests/unit/checks.test.js`** (file's `room()`, `target`, `context`)

```js
it('a room whose only opening is a secret door is not sealed', () => {
   // room() with { id: 'o1', from: 75, to: 125, kind: 'secret' } on r1
   expect(report.counts.sealed).toBe(0);
});
it('a room whose only opening is a window is sealed, since windows block with doors open', () => {
   expect(runChecks(room({ window: true }), target, context).counts.sealed).toBe(1);
});
it('a window whose two sides join with everything shut gives a leak row', () => {
   expect(runChecks(room({ window: true, gap: 30 }), target, context).issues).toContainEqual(['leak', 'o2']);
});
it('a window between two enclosed rooms gets no inside row', () => { /* two rooms sharing the window wall */
   expect(report.counts.inside).toBe(0);
});
it('a window with both sides outside gets no inside row', () => { /* a lone wall run with a window */
   expect(report.counts.inside).toBe(0);
});
it('a second run crossing the middle cell of a left-open opening still blocks it', () => {
   // room() with a 10 px gap { from: 95, to: 105 } on r1 and a run r5 from 300,190 to 300,210 across it
   expect(runChecks(draft, target, context).counts.sealed).toBe(1);
});
it('loose and unhosted rows equal a brute-force oracle on 50 seeded random drafts', () => {
   // for seed 1..50: oracleRows(draft) equals the loose and unhosted rows of runChecks(draft, target, context)
});
```

The generator is a small seeded PRNG in the test file (mulberry32: `t += 0x6D2B79F5`, the usual three steps) making
2 to 12 wall runs of 2 to 6 points inside the target, with about one run in five a zero-length run (two equal points)
and some runs ending within the weld distance (`max(4, gridSize / 8)`) of another run, plus one door per run at
random offsets. `oracleRows` recomputes each end's `loose` flag exactly as `findEnds` does today but without any
prefilter (the rectangle edge, the own run beyond `2 * weld` via `slicePolyline`, every other run via
`projectOnPolyline` from `src/draft/geometry.js`) and the `unhosted` rows by searching the end list per run.

- [ ] **Step 2: Write the gap test in `tests/unit/raster.test.js`**

```js
it('components equals a plain reference flood fill on a seeded random raster', () => {
   // 40 x 30 raster, cells blocked with probability 0.35 (seeded); the reference labels by BFS in index order
   expect(result.labels).toEqual(reference.labels);
   expect(result.sizes).toEqual(reference.sizes);
   expect(result.touchesBorder).toEqual(reference.touchesBorder);
});
```

- [ ] **Step 3: Run them on the current code**

Run: `npx vitest run tests/unit/checks.test.js tests/unit/raster.test.js`. Expected: PASS (gap tests). A failure
here is a finding about current behaviour: stop and report it, do not change product code to fit.

- [ ] **Step 4: Change the scans**

- `runChecks` reads a run's ends as `ends[2 * i]` (start) and `ends[2 * i + 1]` (end) for `draft.runs[i]`
  (`findEnds` pushes start then end per run, in run order) instead of the two `ends.some` scans.
- `findEnds` computes each run's bounding box once, inflated by `weld`, and skips `projectOnPolyline` against a run
  whose box does not hold the end point.
- `components` checks the four neighbours inline instead of building a four-entry array per popped cell.

- [ ] **Step 5: Verify**

Run:
```bash
npx vitest run tests/unit/checks.test.js tests/unit/raster.test.js tests/unit/mapCheck.test.js \
  tests/unit/levelChecks.test.js
```
Expected: PASS, with no test changed after Step 3. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git add tests/unit/checks.test.js tests/unit/raster.test.js src/check/checks.js src/check/raster.js
git commit -m "refactor: speed up the map_check scans behind oracle tests" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 8: Detector helpers and tests

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/detector.md`).

The owner asked for the backlog closed. This task delivers the spec's `thin.js` helpers, the even ink window note and
the detector tests. Output of every detector function stays the same.

**Files:**
- Modify: `src/detect/thin.js`, `src/detect/trace.js` (comment at the `dropSimplePixels` call), `src/detect/ink.js`
  (`inkMask` JSDoc)
- Create: `tests/helpers/mask.js`
- Modify: `tests/unit/thin.test.js`, `tests/unit/trace.test.js`, `tests/unit/ink.test.js`,
  `tests/unit/morphology.test.js`

**Interfaces:**
- Produces, in `src/detect/thin.js`:

  ```js
  export function padMask(mask, width, height) // => { padded: Uint8Array, stride: number, rows: number }
  export function unpadMask(padded, width, height) // => Uint8Array (width * height)
  ```

  `padded` has a one-pixel unset border, entries 0 or 1, `stride = width + 2`, `rows = height + 2`.
- Produces, in `tests/helpers/mask.js`: `export function isConnected(mask, width, height) // => boolean`, moved
  unchanged from `tests/unit/thin.test.js`.

- [ ] **Step 1: Write the tests**

`tests/unit/thin.test.js` and `tests/unit/trace.test.js` import `isConnected` from `tests/helpers/mask.js` and drop
their own copies.

```js
// thin.test.js
it('padMask and unpadMask round-trip thin and tiny masks', () => {
   // for [w, h] of [[5, 4], [1, 1], [1, 6], [6, 1]] and a seeded mask with values 0, 1 and 255:
   expect(Array.from(unpadMask(padMask(m, w, h).padded, w, h))).toEqual(Array.from(m, (v) => (v ? 1 : 0)));
   // every border entry of padded is 0, stride === w + 2, rows === h + 2
});
it('dropSimplePixels leaves thin output unchanged', () => { /* each existing fixture */
   expect(dropSimplePixels(thin(m, w, h), w, h)).toEqual(thin(m, w, h));
});
it('dropSimplePixels removes the corner pixel of a two-pixel-thick L', () => { /* that pixel becomes 0 */ });
it('pruneSpurs applied twice equals once', () => { /* an existing spur fixture */ });
// trace.test.js
it('the three polylines of a T share one end point', () => { /* the existing T fixture */ });
// ink.test.js
it('applies the ratio override', () => {
   // a pixel at 0.8 of its local mean: not ink at the default ratio, ink at { ratio: 0.85 }
});
it('applies the luminance override', () => {
   // a pixel at luminance 220: not ink at the default maxLuma, ink at { maxLuma: 230 }
});
it('rounds an even window up to the next odd box', () => {
   expect(inkMask(g, w, h, { window: 16 })).toEqual(inkMask(g, w, h, { window: 17 }));
});
// morphology.test.js
it('dilate and erode with radius 0 or -1 return an equal new array', () => {
   // for r of [0, -1]: out equals the input and out !== input, for dilate and erode
});
```

- [ ] **Step 2: Run them**

Run:
```bash
npx vitest run tests/unit/thin.test.js tests/unit/trace.test.js tests/unit/ink.test.js \
  tests/unit/morphology.test.js
```
Expected: every test passes except the two `padMask` / `unpadMask` ones, which fail on the missing exports. Any other
failure is a finding about current behaviour: report it.

- [ ] **Step 3: Add the helpers and use them**

Add `padMask` and `unpadMask` to `src/detect/thin.js`; `dropSimplePixels` and `thin` use them in place of their own
pad and unpad loops. The `dropSimplePixels` call at the top of `traceSkeleton` stays; its comment says it is a no-op
on `thin` output (`dropSimplePoints` repeats until a pass deletes nothing) and keeps the exported tracer correct for
any caller. The `inkMask` JSDoc says the box is `2 * floor(window / 2) + 1` pixels a side, so an even `window` gives
the next odd size.

- [ ] **Step 4: Verify**

Run:
```bash
npx vitest run tests/unit/thin.test.js tests/unit/trace.test.js tests/unit/ink.test.js \
  tests/unit/morphology.test.js tests/unit/detect.test.js tests/unit/detectWalls.test.js
```
Expected: PASS. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/detect/thin.js src/detect/trace.js src/detect/ink.js tests/helpers/mask.js tests/unit/thin.test.js \
  tests/unit/trace.test.js tests/unit/ink.test.js tests/unit/morphology.test.js
git commit -m "refactor: share the thin.js pad helpers and test the detector options" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 9: Tool literals carry their handler; closeupDirection

**Agent:** `wiretap:foundry-module-dev`. **Load first:** `wiretap:wiretap-markup` (`references/tools.md`,
`references/commit.md`).

The owner asked for the backlog closed. This task delivers two small kept items: each tool literal is written after its
handler with `handler: xHandler` in it (no `null` placeholder, no later mutation, exported names unchanged), and
`outsideDirection` is renamed `closeupDirection` (it returns the side of the inside point). `docs/plans/` is history
and is not edited.

**Files:**
- Modify: `src/tools/mapAutoWalls.js`, `src/tools/mapCheck.js`, `src/tools/mapCommit.js`, `src/tools/mapEdit.js`,
  `src/tools/mapView.js`
- Modify: `src/commit/wallData.js` (definition near line 59, call near line 216), `tests/unit/wallData.test.js`
  (import line 2, the call near line 340, `describe` near line 607 and its calls)
- Modify: `tests/unit/register.test.js`

- [ ] **Step 1: Write the guard test in `tests/unit/register.test.js`**

```js
it('every shipped tool carries its handler function', () => {
   for (const tool of MARKUP_TOOLS) {
      expect(typeof tool.handler).toBe('function');
   }
});
```

(`MARKUP_TOOLS` from `~/tools/index.js`.) Run `npx vitest run tests/unit/register.test.js`. Expected: PASS (a guard:
it fails if a `null` is left behind).

- [ ] **Step 2: Move each literal below its handler**

In each of the five files: the `xTool` literal moves below `xHandler` and holds `handler: xHandler`; delete the
trailing `xTool.handler = xHandler;` line and the "its handler is set below" typedef wording.

- [ ] **Step 3: Rename**

`outsideDirection` becomes `closeupDirection` in `src/commit/wallData.js` and `tests/unit/wallData.test.js` (import,
calls, `describe` name). The doc comment keeps the sight rule.

- [ ] **Step 4: Verify**

Run:
```bash
npx vitest run tests/unit/register.test.js tests/unit/wallData.test.js tests/unit/mapAutoWalls.test.js \
  tests/unit/mapCheck.test.js tests/unit/mapEdit.test.js tests/unit/mapView.test.js tests/unit/commit.test.js \
  tests/unit/definitionSize.test.js
```
Expected: PASS. Use the Grep tool for `outsideDirection` and `handler: null` under `src` and `tests`. Expected: no
match. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/tools src/commit/wallData.js tests/unit/wallData.test.js tests/unit/register.test.js
git commit -m "refactor: write tool handlers in their literals and name closeupDirection" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 10: Node floor, CRC vectors and map_edit store tests

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/tests.md`,
`references/tools.md`).

The owner asked for the backlog closed and the module release ready. This task states the Node floor the dev tools
need, gives the PNG helper's own CRC known-answer vectors (the PNG test uses `zlib.crc32` as an independent oracle),
and adds the missing `map_edit` store tests. `debug/dumps/markup-backlog-readings.md` ("zlib.crc32") says whether
`zlib.crc32` exists in every version of the range; if not, narrow the range's lower bounds to the first versions that
have it.

**Files:**
- Modify: `package.json`, `README.md` (developer block near line 163), `tests/helpers/png.js`,
  `tests/unit/png.test.js`, `tests/unit/mapEdit.test.js`

**Interfaces:**
- Produces, in `tests/helpers/png.js`: `export function crc32(bytes) // Buffer => number` (today a local function;
  only the `export` is added).

- [ ] **Step 1: Write the tests**

```js
// png.test.js
it('the helper CRC-32 gives the standard check value and 0 for no bytes', () => {
   expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
   expect(crc32(Buffer.alloc(0))).toBe(0);
});
// mapEdit.test.js (file's makeDeps)
it('leaves the stored draft unchanged when a later op of the call is invalid', async () => {
   // a first call adds run r1; a second call [valid add, invalid op] rejects with a message naming 'ops[1]'
   expect(deps.store.get('S1.L1')).toEqual(before); // deep copy taken before the second call
});
it('extends the stored draft on a second call and continues the ids', async () => {
   // two calls each adding one run: the second returns created ['r2'] and runs 2
});
```

Read `src/draft/store.js` for the store's read method name and use it.

- [ ] **Step 2: Run them**

Run: `npx vitest run tests/unit/png.test.js tests/unit/mapEdit.test.js`. Expected: only the CRC test fails (no
export); the `map_edit` ones are gap tests and pass.

- [ ] **Step 3: Export `crc32`, add the floor**

Export `crc32` from `tests/helpers/png.js`. `package.json` gains
`"engines": { "node": "^20.19.0 || ^22.12.0 || >=24.0.0" }` (the intersection of vite `^20.19.0 || >=22.12.0`,
vitest `^20.0.0 || ^22.0.0 || >=24.0.0` and Playwright `>=20`), multi-line like the file's other objects. README's
developer block gains one line naming the floor: `Node ^20.19.0, ^22.12.0 or 24 and later (the dev tools' floor).`

- [ ] **Step 4: Verify**

Run: `npx vitest run tests/unit/png.test.js tests/unit/mapEdit.test.js tests/unit/syntheticImage.test.js`
Expected: PASS. Run: `npm install --package-lock-only` only if `npm` reports the lock out of date; otherwise leave
`package-lock.json`. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add package.json README.md tests/helpers/png.js tests/unit/png.test.js tests/unit/mapEdit.test.js
git commit -m "chore: state the Node floor and test the CRC helper and map_edit store" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 11: map_commit e2e: the approval buttons

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (`references/tests.md`,
`references/commit.md`), `wiretap:wiretap-build-test`, `wiretap:wiretap-write-approval` (read only: it describes
the approval window and its grants).

The owner asked for the backlog closed. This task closes the `commit.spec.js` entry: the spec stops repeating
`OTHER_WALLS_ASK_LIMIT`, the Ask test proves one window carries every old wall, and the second and third buttons of
Wiretap's approval window are tested. Read `debug/dumps/markup-backlog-readings.md` ("Approval grant"): a grant
covers the same MCP session's later calls for `TURN_GRANT_MS` (300000 ms), so the approve-for-this-turn test uses its
own MCP client and closes it, or the grant would answer windows other tests expect.

**Files:**
- Modify: `src/constants.js`, `src/commit/commit.js` (import), `tests/e2e/commit.spec.js`

**Interfaces:**
- Produces, in `src/constants.js` (which imports nothing):
  `export const OTHER_WALLS_ASK_LIMIT = 20;` with its comment; `src/commit/commit.js` imports it from
  `~/constants.js` and no longer defines it. The spec imports it from `../../src/constants.js` (the Playwright runner
  cannot resolve the `~/` paths `commit.js` imports).

- [ ] **Step 1: Move the constant**

As in Interfaces; delete the spec's own `const OTHER_WALLS_ASK_LIMIT = 20;`. Run
`npx vitest run tests/unit/commit.test.js`. Expected: PASS.

- [ ] **Step 2: Change and add the e2e tests in `tests/e2e/commit.spec.js`**

- Ask test: `draftRun` gets a second `add` op (a run 100 px below the first) for this test, so the first commit
  writes at least two walls; the existing `toHaveCount(1)` and `second.json.deleted === first.json.created` then prove
  one window carried every old wall.
- New selector `APPROVE_FOR_TURN` = the window's second button (`button:nth-child(2)`), beside the existing two.
- `test('approve for this turn lets a later commit of the same session delete without a window', ...)`: its own
  `connectMcp()` client, closed in a `finally`; first commit; `setMapDeletes(page, 'ask')`; `useHumanEndpoint(page)`;
  ticker stopped as the Ask test does; second commit, click `APPROVE_FOR_TURN`; a third commit (after one more
  `map_edit`) resolves with `deleted` equal to the second's `created` while
  `expect(page.locator(APPROVAL_WINDOW)).toHaveCount(0, { timeout: POLL_MS })` holds.
- `test('deny in the approval window keeps both sets and names APPROVAL_DENIED', ...)`: as the Ask test up to the
  window, then click `DENY`; the result's `deleteError` starts with `APPROVAL_DENIED`,
  `deleted` is 0, `keptModule` equals the first commit's `created`, and `readWalls` holds both sets.
- Every wait inside the page is at most `POLL_MS`; unanswered windows are denied in a `finally` as the Ask test does.

- [ ] **Step 3: Run the e2e files that read what changed**

Check the shared resources (Global Constraints). Run:
`npx playwright test tests/e2e/commit.spec.js tests/e2e/tools.spec.js`
Expected: every test passes. Run: `npx eslint src tests scripts`. Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add src/constants.js src/commit/commit.js tests/e2e/commit.spec.js
git commit -m "test: e2e the approval buttons of map_commit" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

---

### Task 12: LF line endings in the repository and the checkout

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup` (SKILL.md "Guide skill").

The owner asked for the backlog closed. The guide's served size depends on the checkout's line endings: measured,
`git ls-files --eol skills` shows `i/lf w/crlf` with `core.autocrlf` true, so the served `SKILL.md` is one byte per
line larger than the committed one. A `.gitattributes` makes every checkout LF. Renormalizing changes only the index
(already LF), so the CRLF working files are recycled and checked out again.

**Files:**
- Create: `.gitattributes`
- Modify: `tests/unit/guideSkill.test.js`

- [ ] **Step 1: Write the failing test**

```js
it('holds no carriage return in either guide file', () => {
   expect(SKILL.includes('\r')).toBe(false);
   expect(REFERENCE.includes('\r')).toBe(false);
});
```

Run: `npx vitest run tests/unit/guideSkill.test.js`. Expected: FAIL on this checkout.

- [ ] **Step 2: Add the attributes and commit**

`.gitattributes` holds one line: `* text=auto eol=lf`. Then `git add --renormalize .` and:

```bash
git add .gitattributes tests/unit/guideSkill.test.js
git commit -m "chore: keep LF line endings in the repository and the checkout" \
  -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

- [ ] **Step 3: Check out the CRLF files again**

Run `git status --short`. Expected: empty (if not, stop: another change is in the tree). Write the paths that
`git ls-files --eol` shows with `w/crlf` to `debug/dumps/crlf-paths.txt` (PowerShell `Select-String -Pattern 'w/crlf'`,
the path is the last field). `trash` each path (forward slashes), then `git checkout -- <those paths>`. Then
`git ls-files --eol` piped to `Select-String -Pattern 'w/crlf'`. Expected: no line. `git status --short`. Expected:
empty. Recycle `debug/dumps/crlf-paths.txt`.

- [ ] **Step 4: Verify and measure**

Run: `npx vitest run tests/unit/guideSkill.test.js`. Expected: PASS. Measure each guide file's served size as the
test's `servedText` computes it (bytes on disk with the name rewrite) and report `8000 - size` for `SKILL.md` (the
room Task 13 writes into the skill).

---

### Task 13: Docs, skills, graph

**Agent:** `wiretap:wiretap-coder`. **Load first:** `wiretap:wiretap-markup`, `wiretap:wiretap-codebase-core`
("Keeping the skills current").

The owner asked for the backlog closed and the module release ready; the project rules make the tracking files and the
`wiretap-*` skills part of finishing a plan. All code tasks are done.

**Files:**
- Modify: `docs/TODO.md`, `docs/PROGRESS.md`, `docs/CLOSED_BUGS.md` (this repository has no `docs/PLAN.md`)
- Modify (outside the repository): `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-markup/`
  `SKILL.md`, `references/commit.md`, `references/checks.md`, `references/detector.md`, `references/tests.md`,
  `references/tools.md`, `references/auto-walls.md`

- [ ] **Step 1: Apply the detector threshold**

From `debug/dumps/markup-backlog-readings.md` ("Detector cost"): a median whole `detectRuns` over 1,000 ms is a
user-visible cost (detection is synchronous on the GM's main thread). Under it, the detector TODO entry ("Per-pixel
allocations ...") is deleted. Over it, the entry stays with the numbers and slowest stage, and you report it to the
controller (a fix gets its own design).

- [ ] **Step 2: Tracking files**

- `docs/TODO.md`: delete every built, tested, measured or stale entry (stale: the pre-multi-level walls, since nothing
  is published and walls without a home belong to no commit; the `DESCRIPTION_MAX_CHARS` entry, already
  `DESCRIPTION_TARGET_CHARS`). What remains is the "Features" section reworded as three owner decisions, each with the
  spec's recommendation: square and hex grids (out of 0.1.0, keep the README limit), lights (wiretap-lumen holds them;
  drop here), answer keys and scoring (drop here; a separate read-only dev tool if wanted).
- `docs/CLOSED_BUGS.md`: the two fixed bugs (counts after a failed delete; the hairpin hole), in the file's format.
- `docs/PROGRESS.md`: one entry for this work with the detector medians, the guide room after LF, and the live-run
  results (`debug/dumps/markup-backlog-live.json`).

- [ ] **Step 3: Skills (current state only, each claim read from the code)**

- `SKILL.md`: tool objects carry `handler` in the literal; the guide room figure from Task 12 and LF checkouts;
  `OTHER_WALLS_ASK_LIMIT` in `constants.js`.
- `references/commit.md`: the count rule (read from the scene after the delete loop), `DELETE_NOTE`,
  `closeupDirection`.
- `references/checks.md`: the exemption band, `reach`, the wrap on closed runs, the `blockSegment` predicate, the
  end index and box prefilter.
- `references/detector.md`: `padMask`, `unpadMask`, the odd ink box.
- `references/auto-walls.md`: the three background texts.
- `references/tests.md`: the new tests, `tests/helpers/mask.js`, `background.test.js`, `engines`, the helper's
  exported `crc32`, the e2e approval-button tests.
- Measure each edited `SKILL.md` (`(Get-Item <path>).Length`). Expected: under 20,000 characters.

- [ ] **Step 4: Release checks, graph and commit**

Run: `npm test`, `npx eslint src tests scripts`, `npm run build`, `npm run check:release`. Expected: all exit 0.
Run `graphify update .` in the repository. Then:

```bash
git add docs/TODO.md docs/PROGRESS.md docs/CLOSED_BUGS.md
git commit -m "docs: close the markup backlog" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01GuTjnWMoGZ1pmZto7TwRum"
```

- [ ] **Step 5: Report** the skills edited with measured sizes, the graph result, the detector verdict and any skill
claim found wrong and fixed.

---

## Model/Effort directives

Execution method: one at a time (superpowers:subagent-driven-development with dispatching-sdd-agents); loop owner
mainline.

Implementers as named per task (wiretap:wiretap-coder; wiretap:foundry-module-dev for Tasks 4 and 9). Reviewers per
task: wiretap:wiretap-spec-reviewer then wiretap:wiretap-code-reviewer; Tasks 1 and 5 produce readings only and are
checked by the controller against their expected outputs. Final review: sdd-final-reviewer.

## Buddy-check directives

None. No task touches a security boundary, the approval or permission path, process spawn or a protocol: Task 11
tests Wiretap's approval window from outside without changing it, and Task 2 only reads the scene after the delete.
