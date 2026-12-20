# Markup backlog design

Date: 2026-12-20. Status: design. Scope: the wiretap-markup repository only.

## Intent

The owner wants every open backlog item of Wiretap Markup closed and the module ready to release. The backlog is
`docs/TODO.md` (`docs/OPEN_BUGS.md` says "None", and `docs/PROGRESS.md` names no other open item). This design
fixes the two real bugs in it, builds the small kept items, removes the stale entries, measures the one performance
worry before anything is built for it, and puts the three feature ideas to the owner.

## Goals

- `map_commit` reports exact deleted and kept counts after a delete that failed part way.
- `map_check` no longer leaves a wall unblocked far from a left-open opening just because the wall passes the
  opening's middle cell.
- The guide skill's served size is the same on every machine (LF line endings in the repository and the checkout).
- Each kept TODO entry is built or tested as listed below, and `docs/TODO.md` ends holding only the owner's pending
  feature ideas.
- Every behaviour change has a test that fails before the change and passes after it.

## Non-goals

- Release packaging of the add-on: manifest and download URLs, a release workflow, the `requires` manifest URL of
  Wiretap, `NOTICE.md`. A separate Wiretap release design covers them.
- Square and hex grids, lights, answer keys: owner decisions, listed below, none built.
- Detector speed work, unless the measurement step below shows a user-visible cost (then it gets its own design).
- `sharedRows` and `linkRows` in `src/check/levelChecks.js` (also quadratic): no backlog entry names them.
- Any change to Wiretap (the sidecar and `shared/` are being edited elsewhere).

## Anti-goals (a failure even if it works)

- A count fix that guesses: parsing Wiretap's error text, or assuming a chunk was all-or-nothing.
- A `map_check` change that alters any row on a draft without the hairpin case (the existing check tests must pass
  unchanged).
- A kept benchmark script, test-only switch or override in the repository.
- A new error code or guide sentence where the agent's next step does not change.

## Constraints

- Wiretap's project rules apply (120 columns, multi-line `{}` and literals, typed and commented variables, JSDoc on
  every function, present-tense comments, no history, `trash` only, debug output in `debug/dumps/`).
- `src/` imports nothing from Wiretap; handlers use only `ctx.core` and `ctx.signal`.
- No backwards compatibility: nothing is published, so names change freely and nothing is migrated.
- `tests/unit/noWallClockBounds.test.js` forbids duration assertions; timing is never a test.
- The guide files must stay at most 8,000 UTF-8 bytes as `read_skill` serves them (`tests/unit/guideSkill.test.js`).
- E2E waits inside a loaded page are at most 1,000 ms (`POLL_MS` in the specs).

## Approaches considered

For the partial-delete counts:

1. **Read the counts from the scene after the delete step (chosen).** Foundry's client removes each deleted document
   from the scene's embedded collection before the delete call resolves (read: `client/data/client-backend.mjs`,
   `_deleteDocuments` awaits `#handleResponse`, and `#handleDeleteDocuments` calls `collection.delete(id)`). So
   after the loop, finished or not, a doomed document whose id is no longer in `scene.walls` or `scene.regions` was
   deleted. One rule for success and failure; the chunk arithmetic goes away.
2. Parse "N of M documents were deleted" from Wiretap's `WRITE_NOT_APPLIED` text. Rejected: fragile, and absent for
   `APPROVAL_DENIED` and `APPROVAL_STALE`.
3. Have `ctx.core.deleteDocuments` report the deleted uuids on failure. Rejected: a change to Wiretap's public core
   API for a fact the scene already holds.

For the left-open opening:

1. **Limit each opening's exemption to the part of its own run near it, by arc length (chosen).** Every segment is
   drawn exactly as today; a cell is skipped only when it is an opening's middle cell and the segment passes it within
   that opening's arc band. Rows change only where a far part of the run crosses the cell. Splitting the stretches at
   the band edges was rejected: Bresenham from A to M plus M to B is not the same cell set as A to B, so rows would
   shift near every left-open opening.
2. Count how many pieces cover each cell and clear a cell only when the opening's neighbours alone cover it. Exact,
   but needs a counted raster and a change to `raster.js`.
3. Document a quarter-space resolution limit. Rejected: leaves a known false negative and costs guide bytes.

For the tool objects' `handler: null`:

1. **Handler function first, the tool literal after it with `handler: xHandler` (chosen).** No placeholder, no later
   mutation, exported names unchanged, reads top to bottom.
2. Keep the literal on top and rely on function hoisting. Works (the eslint config has no `no-use-before-define`),
   but reads as a use before the definition.
3. Export `definition` and `handler` separately and assemble in `src/tools/index.js`. Rejected: churns every test
   import for no behaviour gain.

## Design

### Bug: exact counts after a failed delete (`src/commit/commit.js`)

Now: `commitDraft` deletes `doomed = doomedWalls.concat(ownRegions)` in chunks of `COMMIT_CHUNK` (500) and adds a
chunk's length to `deleted` only when its call resolves. Wiretap's delete groups one call by parent and document
class and deletes the groups one after another, so a chunk holding walls and regions can remove its walls and then
throw (a GM cancel, a hook refusing the regions). The walls are gone but counted as kept.

Change:

- Keep the delete loop and its `progress` lines (`delete <done>/<total>` per finished chunk); `done` becomes a
  local count of the documents in finished chunks, used only for those lines.
- After the loop, success or failure, build one `Set` of the ids still on the scene from `[...scene.walls]` and
  `[...scene.regions]` (iteration works on Foundry collections and on the test fakes' arrays). Then:
  - `deleted` = own walls gone + other walls gone (other walls only when `removeOtherWalls`);
  - `keptModule` = own walls still present; `keptOther` = `other` walls still present when `removeOtherWalls` is
    true, else `other.length` as now (a wall the GM removed by hand meanwhile is not the commit's to report);
  - `regionsDeleted` = own regions gone; `keptRegions` = own regions still present.
- Delete the five arithmetic lines after the loop. The ids are read from `target.scene`, the live scene document;
  `own`, `other` and `ownRegions` were listed before the creates, so this commit's new documents are never counted.
- `DELETE_NOTE` becomes: `'A failed delete may already have removed some of the old walls and regions; the counts
  are read from the scene after the failure. Call map_commit again once the user allows it.'` (keeps the "may
  ... some" wording the existing `oldKeptClaims` test pins).
- A helper `countRemaining(documents, presentIds)` (returns the number of `documents` whose `id` is in the set)
  keeps the five counts to one line each.

Unverified: whether the Foundry server applies one delete request atomically. It does not matter here: the counts
read whatever the client's collection holds after the awaited call, which is what the GM sees.

### Bug: left-open opening exemption (`src/check/checks.js`, `blockDraft`)

Now: per run, one `keepOpen` set holds the raster cell at the middle of every left-open opening (an opening whose
kind is not in `blockingKinds`), and every stretch of that run skips those cells. If a far stretch of the same run
crosses that cell (a hairpin or a stub), the wall has a one-cell hole there, so a room can read as open: a missed
`sealed` row in the doors-open pass, and a wrong component in the shut pass.

Change:

- For each left-open opening build an exemption `{ cell, from, to }`: `cell` the middle cell as now, and the arc
  band `from = middle - reach`, `to = middle + reach`, where `middle = (opening.from + opening.to) / 2` and
  `reach = (opening.to - opening.from) / 2 + 2 * raster.cell`. Two cells cover the Bresenham end cells of the
  neighbouring stretches (a cell diagonal is about 1.41 cells), which is the only way a run's own stretch reaches the
  middle cell near the opening. On a closed run (first point equal to the last; the detector traces closed loops,
  `src/detect/trace.js`) the band wraps: an offset is in the band when its distance to `middle` modulo the run
  length is at most `reach`.
- `blockSegment` (`src/check/raster.js`) takes `keepOpen` as a function `(index, column, row) => boolean` instead of
  a `Set`; a cell is skipped when it returns true. Its only callers are `blockDraft` and `tests/unit/raster.test.js`
  (which passes none).
- `blockPiece` draws the same segments as today. For each segment it passes a function that returns true only when
  `index` is the cell of an exemption of this run and the arc offset of the cell's centre projected on this segment
  (the segment's start offset plus the clamped projection length) lies in that exemption's band.
- The doc comment of `blockDraft` states the new rule: the middle cell of a left-open opening is left unblocked only
  by the part of its own run within `reach` of the opening; another run, or a far part of the same run, still blocks
  it.

The two existing narrow-door tests (`checks.test.js`, "a door narrower than two raster cells ...") pin that the
near case still leaves a gap.

### Small kept items

- **`handler: null`** (`src/tools/mapAutoWalls.js`, `mapCheck.js`, `mapCommit.js`, `mapEdit.js`, `mapView.js`):
  move each `xTool` literal below its handler and write `handler: xHandler` in it; delete the trailing
  `xTool.handler = xHandler;` line and the "its handler is set below" typedef wording. Exported names stay.
- **Rename** `outsideDirection` to `closeupDirection` in `src/commit/wallData.js` (definition and its one call)
  and `tests/unit/wallData.test.js` (import, the call and the `describe` name). The doc comment keeps the sight
  rule. `docs/plans/` is history and is not edited.
- **`thin.js` helpers** (`src/detect/thin.js`): `padMask(mask, width, height)` returns
  `{ padded, stride, rows }` (a `Uint8Array` with a one-pixel unset border, entries 0 or 1);
  `unpadMask(padded, width, height)` returns the inner `Uint8Array`. `dropSimplePixels` and `thin` use them. The
  `dropSimplePixels` call at the top of `traceSkeleton` (`src/detect/trace.js`) stays: it is a no-op on `thin`
  output (`dropSimplePoints` repeats until a pass deletes nothing) and it keeps the exported tracer correct for any
  caller. Its comment says so.
- **Even ink window** (`src/detect/ink.js`): the JSDoc of `inkMask` says the box is `2 * floor(window / 2) + 1`
  pixels a side, so an even `window` gives the next odd size. No output change.
- **Node floor and CRC vectors**: `package.json` gains `"engines": { "node": "^20.19.0 || ^22.12.0 || >=24.0.0" }`,
  the intersection of the dev tools' own floors (read from `node_modules`: vite `^20.19.0 || >=22.12.0`, vitest
  `^20.0.0 || ^22.0.0 || >=24.0.0`, Playwright `>=20`). Unverified: that `zlib.crc32`, which the PNG test uses as
  an independent oracle, exists from Node 20.15 and 22.2, inside that range; the first build step reads the Node docs
  and narrows the range if not. README's developer block names the
  floor in one line. `tests/unit/png.test.js` also gains known-answer vectors on the helper's own `crc32`
  (`tests/helpers/png.js`): `crc32("123456789") === 0xCBF43926` (the standard CRC-32 check value) and the empty
  input `=== 0`.
- **`map_check` scans** (`src/check/checks.js`, `src/check/raster.js`), behaviour preserving:
  - `runChecks` reads a run's two ends as `ends[2 * i]` and `ends[2 * i + 1]` (`findEnds` pushes start then end
    per run, in run order) instead of two `ends.some` scans per run.
  - `findEnds` computes each run's bounding box once, inflated by `weld`, and skips `projectOnPolyline` against a
    run whose box does not hold the end point.
  - `components` checks the four neighbours inline instead of building a four-entry array per popped cell.
- **Background decode text** (`src/scene/background.js`): the code stays `BACKGROUND_UNREADABLE` (the agent's next
  step, telling the GM to fix the background, is the same). When `decode()` rejects, `loadImage(document, src)`
  sends one `HEAD` request for `src` with `document.defaultView.fetch` (the window it already uses for `Image`, so
  a test fakes both on the same object; no new parameter). The text then reads:
  - response not `ok`: `The background image is missing (HTTP <status>): <src>`;
  - response `ok`: `The background image could not be decoded: <src>`;
  - fetch rejected: today's `The background image could not be loaded: <src>`.
  No guide change.
- **`.gitattributes`** at the repository root: `* text=auto eol=lf`, then `git add --renormalize .` in the same
  commit. Renormalizing changes only the index, which is already LF; the working files stay CRLF until they are
  checked out again. So, with no uncommitted changes, the builder lists the files `git ls-files --eol` shows as
  `w/crlf`, recycles them with `trash` and runs `git checkout -- <those paths>`, then confirms
  `git ls-files --eol` shows no `w/crlf`. Measured: `git ls-files --eol skills` shows `i/lf w/crlf` for both guide
  files with `core.autocrlf` true, so today's working tree is CRLF and the served `SKILL.md` is one byte per line
  larger than the committed one. After the change the builder re-measures the room and writes the new figure into the
  wiretap-markup skill.

### Stale entries removed from `docs/TODO.md`

- **Walls committed before multi-level support carry no home level.** Nothing is published (`module.json` version
  0.1.0, no release), so such walls exist only in the author's test worlds, and the code already treats a wall
  without a home as belonging to no commit (`levelWalls` in `src/commit/commit.js`).
- **`definitionSize.test.js` names its 160 constant `DESCRIPTION_MAX_CHARS`.** It is already
  `DESCRIPTION_TARGET_CHARS` (`tests/unit/definitionSize.test.js:19`).
- The `isConnected` and T-junction parts of the detector test entry are partly done: `isConnected` is asserted in
  `thin.test.js` and duplicated in `trace.test.js`; `trace.test.js` counts the polylines of a T but not where they
  meet. Only the missing parts are built (below).

### Measurement step: detector cost

Not a kept tool. The builder writes a scratch script under `debug/dumps/` (gitignored, not linted) that builds a
dense synthetic dungeon with `tests/helpers/syntheticImage.js` at the detector's 2,048-pixel work cap
(`src/auto/detectWalls.js`) and times each stage of `detectRuns` (`src/detect/detect.js`) and the whole call, three
runs, median, on a quiet machine. Threshold: a whole `detectRuns` over 1,000 ms is a user-visible cost (detection is
synchronous on the GM's main thread, so the page freezes). Under it: record the numbers in `docs/PROGRESS.md`, delete
the TODO entry, recycle the script with `trash`. Over it: record the numbers and the slowest stage, keep the TODO
entry, and report to the controller; a fix gets its own design.

## Tests

Each new test is run once before its change and must fail (for behaviour changes) or is a pure gap test that passes
on the current code (for coverage-only items, marked "gap").

`tests/unit/commit.test.js`:
- The fake scene's `walls` and `regions` stay arrays; a new fake core option `removeFrom(scene)` makes
  `deleteDocuments` splice the named documents out of them. Success-path tests use it so the scene reflects the
  delete.
- A chunk with one own wall and one own region whose delete removes the wall and then throws `WRITE_NOT_APPLIED`:
  `deleted` 1, `keptModule` 0, `regionsDeleted` 0, `keptRegions` 1. Fails today (`deleted` 0, `keptModule` 1).
- 501 own walls (two chunks): the second call removes its one wall and then throws. Expect `deleted` 501 and two
  `deleteDocuments` calls. Fails today (`deleted` 500).
- A refusal before anything is removed keeps every count as kept (the existing refused-delete test, now with
  `removeFrom`).

`tests/unit/checks.test.js`:
- Hairpin: a solid square room (gridSize 100, cell 25) where one run continues past a corner, turns back and ends in
  a stub crossing that room's own wall, with a `gap` opening on the stub whose middle cell is the wall cell the stub
  crosses, and the crossing at least `reach` of arc length away from the wall stretch. The opening is longer than
  three cells, so the stub's own blocked stretches do not plug the hole's other neighbours. Expect a `sealed` row.
  Fails today (the hole opens the room).
- A closed loop run with a narrow `gap` opening next to its seam (first point) still leaves the room open (no
  `sealed` row): pins the band wrap. The builder picks exact coordinates and confirms the middle cell matches.
- A second run crossing a left-open opening's middle cell still blocks it (gap).
- Secret door: a room whose only opening is a `secret` door gives no `sealed` row (gap).
- A room whose only opening is a `window` gives a `sealed` row, since windows block in the doors-open pass (gap).
- A `window` whose two sides are one component in the shut pass (the room also has a gap elsewhere) gives a
  `["leak", <window id>]` row (gap).
- A window between two enclosed rooms, and one with both sides outside: no `inside` row (gap).
- Scan equality: on 50 seeded random drafts (a small seeded generator in the test file), the loose flags and the
  `unhosted` rows equal those of a brute-force oracle in the test (each end against every point of every other run
  and its own far stretch). Gap test; it guards the box prefilter and the end index.

`tests/unit/raster.test.js`: `components` on a seeded random raster equals a plain reference flood fill in the test
(gap).

Detector (gap tests unless noted):
- `ink.test.js`: a pixel at 0.8 of its local mean is not ink at the default ratio and is ink at `ratio: 0.85`; a
  pixel at luminance 220 is not ink at the default `maxLuma` and is ink at `maxLuma: 230`; `window: 16` and
  `window: 17` give the same mask.
- `morphology.test.js`: `dilate` and `erode` with radius 0 and -1 return an equal mask that is a new array.
- `thin.test.js`: direct tests of `padMask` and `unpadMask` (round trip, border unset); `dropSimplePixels(thin(m))`
  equals `thin(m)` for the existing fixtures; `dropSimplePixels` removes the corner pixel of a two-pixel-thick L;
  `pruneSpurs` applied twice equals once.
- `trace.test.js`: the three polylines of the T share one end point.
- `isConnected` moves to `tests/helpers/mask.js` and both test files import it.

`tests/unit/mapEdit.test.js` (gap): a stored draft is unchanged after a call whose second op is invalid (and the
call rejects naming `ops[1]`); a second successful call extends the stored draft and new ids continue.

`tests/unit/register.test.js`: every `MARKUP_TOOLS[i].handler` is a function. A guard for the refactor, not a
fails-first test: it passes today and fails if a `null` is left behind.

`tests/unit/background.test.js` (new): a fake `Image` whose `decode` rejects with an injected `fetch` returning
`{ ok: false, status: 404 }`, then `{ ok: true }`, then rejecting: code `BACKGROUND_UNREADABLE` each time, text
naming 404, "decoded", and the generic text. The first two fail today.

`tests/unit/png.test.js`: the two CRC vectors.

`tests/unit/guideSkill.test.js`: both guide files hold no `\r` (fails today on this checkout).

`tests/e2e/commit.spec.js`:
- Move `OTHER_WALLS_ASK_LIMIT` to `src/constants.js` (which imports nothing) and import it in the spec from
  `../../src/constants.js` instead of repeating 20. `src/commit/commit.js` imports `~/` paths, which the Playwright
  runner cannot resolve, so the spec cannot import it from there.
- In the Ask test, the commit that deletes the first commit's walls opens exactly one approval window (already
  asserted with `toHaveCount(1)`); add a draft of more than one wall so "every old wall in one window" is real.
- Approve for this turn: the second button; a later `map_commit` in the same turn deletes without a window.
  Unverified: what bounds a turn for the e2e MCP client; the builder reads `src/bridge/approvals/grants.js` in Wiretap
  first and drops the "later call" half if a turn cannot span two calls from the test.
- Deny (third button): the commit returns `deleteError` starting `APPROVAL_DENIED` and both sets of walls remain.

Phase run: `npm test`, `npm run eslint` on the source folders, and `npx playwright test tests/e2e/commit.spec.js
tests/e2e/tools.spec.js` (the e2e files that read what changed), within 10 minutes.

## Documentation

- `docs/TODO.md`: delete every built, tested, measured or stale entry. What remains is the "Features" section,
  reworded as the three owner decisions below, until the owner rules.
- `docs/PROGRESS.md`: one entry for this work, with the detector measurement numbers.
- Guide `skills/wiretap-markup/reference.md`: the `map_commit` note sentence matches the new `DELETE_NOTE` ("the
  counts are read from the scene after the failure"). Re-measure the served size.
- README: the Node floor in the developer block.
- wiretap-markup skill (plugin folder, not committed): `SKILL.md` (tool objects carry `handler` in the literal; the
  guide room figure and LF), `references/commit.md` (count rule, `DELETE_NOTE`, `closeupDirection`),
  `references/checks.md` (exemption band), `references/detector.md` (`padMask`, `unpadMask`, odd ink box),
  `references/tests.md` (new tests, `tests/helpers/mask.js`, engines).

## Owner decisions pending

1. **Square and hex grids.** Today all geometry is in scene pixels and README states "Built for gridless maps".
   Recommendation: out of 0.1.0; keep the README limit and drop the TODO line. A later snap option on `map_edit`
   would be a square-only first step.
2. **Lights.** The entry itself says "as a separate module"; the add-on wiretap-lumen now holds light tools.
   Recommendation: drop the line from this repository.
3. **Answer keys and automatic scoring** from walls the GM corrected. An evaluation feature that would need to record
   the GM's edits. Recommendation: drop from this repository; if wanted, a separate read-only dev tool that compares
   `map_commit` output with a corrected scene.

## Left to the builder

- Exact coordinates of the hairpin test and the random draft generator, within the rules above.
- Whether `countRemaining` is a named helper or inline, if the five count lines read clearly without it.
- The words of the commit messages; one commit per item group (bugs, small items, tests, LF, docs).
- The first build step measures every "Unverified:" fact above: the `zlib.crc32` Node versions and the turn bound
  of an approval grant.
