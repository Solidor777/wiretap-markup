# Progress

## M1: map markup add-on

Status: the tools, the detector and the guide skill are built and tested. Every bug in the bug list is fixed and listed
in `CLOSED_BUGS.md`. The comparison of the draft against tracing without it has run; the owner judges the views by
eye (see "The comparison").

### What shipped

- Module `wiretap-markup` for Foundry v14, requiring Wiretap. Registers on `wiretap.registerTools` (API version 1): five
  tools and the guide skill `wiretap-markup__markup`. No runtime dependency, no import from Wiretap.
- `map_view`: one PNG of a level map with a labelled scene-pixel lattice, optionally with the draft or the scene's walls
  drawn over it. Images fit Wiretap's size bound.
- `map_draft`: a code-made first draft of long straight walls and the gaps in them (ink mask, morphology, thinning,
  tracing, collinear merging, welding, confidence rating), in the GM's browser. Writes nothing to the scene.
- `map_edit`: small edits to the draft by id (add, delete, move, insert, split, join, set, opening), all or none.
- `map_check`: loose ends, unhosted openings, sealed rooms, leaks and unclassified openings by id; sets the inside side
  of windows it can place.
- `map_commit`: writes the draft as walls flagged `flags['wiretap-markup']` in chunks through Wiretap's write tools,
  replaces only its own earlier walls, asks before committing over many hand-made walls, and passes a reason to
  Wiretap's approval window. Clear and close-up windows, the latter as a movement wall plus a one-sided sight wall when
  the inside side is known.
- The Default window style world setting (clear, close-up or mixed; mixed by default).
- The e2e harness: Wiretap's gate sidecar, a recorded and restored world state, prefixed scenes, a synthetic map.
- README, this file, TODO and a codebase skill in the Wiretap skills plugin.

### Tests (fresh run)

- Unit: `npm test`, 36 test files, 256 tests, all pass.
- e2e: `npx playwright test`, 14 tests, all pass.
- `npm run eslint`: 0 errors, 0 warnings.
- Wiretap's own `npm test`: 176 test files, 3649 passed and 3 skipped.
- Both release checks pass.

### The comparison

24 Opus sessions: 6 maps with 2 variants each (12 map-variants), each run once without the draft ("trace") and once
with it ("draft"). All 24 finished; none timed out or failed. No trace run called `map_draft`; every draft run did. The
owner judges the views by eye.
The output is outside both repositories: `~/.claude/work/map-markup/comparison/report.html` and
`summary.md`. The owner decides whether to keep `map_draft`.

Totals as reported by Claude Code:

| | trace | draft |
|---|---|---|
| Runs | 12 | 12 |
| Input tokens | 468 | 434 |
| Cache creation tokens | 693,529 | 695,705 |
| Cache read tokens | 13,028,097 | 12,151,415 |
| Output tokens | 160,211 | 171,067 |
| Turns | 286 | 298 |
| Cost | $11.3599 | $11.4190 |
| Tool calls | 274 | 286 |
| Time | 2629.6 s | 2802.4 s |

### Known problems

None open in `OPEN_BUGS.md`. Deferred work is in `TODO.md`.

## Auto walls

The owner's ruling is in `~/.claude/work/map-markup/user-words.md` (2026-12-03 evening and 2026-12-04):
turn the draft tool into an automated function that runs from a button, a macro or an agent, where agents marking up on
their own do not start from it, and end it in a confirmation dialog, for when you want to do it by hand but want
something to start with.

### What shipped

- `map_draft` is removed, with no alias. Its detector stays and feeds auto walls. The draft model no longer carries
  `source` or `confidence`.
- `src/auto/`: `runAutoWalls` finds the level's walls (the whole map or a `region`), asks the GM, places the new walls
  and replaces only earlier auto walls. Every wall it places carries `flags['wiretap-markup'].source = 'auto'`; openings
  the detector finds stay gaps, and doors and windows are not detected.
- The GM-only **Auto walls** button in the Walls controls, the macro
  `game.modules.get('wiretap-markup').api.autoWalls({ sceneId, levelId, region, confirm })` (`confirm: false` skips the
  dialog) and the confirmation dialog, whose Cancel button is the default.
- The agent tool `map_auto_walls` (`region`, `timeoutMs` 1,000 to 600,000), for when the user asks for it. It always
  shows the dialog and writes through Wiretap's core, so replacing earlier auto walls meets **Map deletes**.
- `map_commit` treats auto walls as hand-made walls: it keeps them and counts them toward the 20-wall ask.
- The guide skill, README and the `wiretap:wiretap-markup` codebase skill (with new references `auto-walls.md` and
  `commit.md`) describe the new state.

### Tests (fresh run)

- Unit: `npm test`, 42 test files, 297 tests, all pass.
- e2e: `npx playwright test`, 20 tests, all pass.

## M2: multi-level maps

Wiretap numbers this milestone M25. Design: `specs/2026-12-05-wiretap-markup-m2-multilevel-design.md`; plan:
`plans/2026-12-10-wiretap-markup-m2-multilevel.md`. The owner's words are in
`~/.claude/work/markup-m25/user-words.md`.

### The owner's rulings

- 2026-12-05 design (approved that day): stairs (walked) and ladders (climbed) between levels, committed as Foundry
  regions with the v14 `changeLevel` behaviour, marked and replaced like the tool's own walls, drawn in `map_view`, no
  automatic stair detection; shared walls both ways: the agent marks a run's levels (one wall with several levels or
  every level), and `map_check` suggests matches across level drafts within a tolerance; `map_view` moves onto
  Wiretap's core view; size rules warn and never refuse; the plan runs in two phases, failing tests first, then the
  work.
- 2026-12-10: half a grid space as the merge tolerance, and a shared wall owned by the level whose draft it was drawn
  on (its home level): "Approved". Then: "Make the merge tolerance a setting default to 0.5 grid spaces".

### What shipped

- The draft holds `links` (`k<n>`: an outline of three or more points, two or more level ids, kind `stairs` or
  `ladder`) and an optional `levels` on runs (a list holding the home level, or `all`). The `map_edit` op `link`;
  `delete`, `move`, `insert` and `set` work on links; `add` and `set` take `levels`. The store lists every draft
  of a scene (`forScene`). New files: `src/draft/links.js`, `src/draft/opInput.js`.
- `map_check` adds the rows `link-levels`, `link-wall` and `shared` (`src/check/levelChecks.js`), comparing the
  drafts of the scene held in memory within the Merge tolerance.
- The Merge tolerance world setting (`mergeTolerance`, GM only, grid spaces 0 to 5, default 0.5).
- `map_commit` writes each run piece once with the run's levels, one region per link (`src/commit/regionData.js`),
  and replaces only the walls and regions whose flag names the committed level as home. Hand-made walls and regions
  stay. New refusals `LEVELS_INVALID` and `LINK_LEVELS_INVALID`; new result fields `regionsCreated`,
  `regionsDeleted` and `keptRegions`.
- `map_view` calls Wiretap's `ctx.core.viewScene`; the draft is painted by its `draw` hook
  (`src/view/draftLayer.js`). Markup's own renderer, lattice planner and PNG encoder (`src/view/render.js`,
  `plan.js`, `encode.js`) are removed; `src/view/walls.js` keeps the draft colours and `wallsOnLevel`.
- The guide skill covers stairs, ladders, shared walls and the order of work across levels; its two files fit
  Wiretap's 8,000-byte `read_skill` cap, guarded by a test over every guide file.
- Seven bugs are fixed and listed in `CLOSED_BUGS.md`. Four the full runs found: `map_edit`'s listed definition over
  Wiretap's 800-byte guideline with an uncapped `levels` list, the guide `SKILL.md` and then `reference.md` over the
  result cap, and an e2e test that pinned the `map_edit` result without `links`. Three the review found: the note after
  a delete that stopped partway said the old walls and regions were all kept (it now says a failed delete may have
  removed some and the counts cover only the delete chunks that finished), the `map_commit` description named only
  stair regions, and a stale comment in `tests/e2e/walls.js`.

### Tests (fresh run, 2026-12-10)

- Unit: `npm test`, 44 test files, 350 tests, all pass. `npm run eslint`: no findings.
- e2e: `npx playwright test`, 24 tests, all pass, the four of `multilevel.spec.js` included.
- Wiretap's own `npm test`: 221 test files, 4,260 passed and 3 skipped.
- `npm run build` and `npm run check:release` pass in both repositories.

### Owner answers after the milestone (2026-12-12)

- The `map_edit` description names every operation; the listed definition is 945 bytes, over Wiretap's 800-byte
  guideline.
- The size and description-length checks warn instead of failing, as Wiretap's do. The e2e registry test expects that
  one warning.
- `npm test` 352 passed. e2e: 23 of 24 passed, then `tools.spec.js` passed once its check was corrected.

### Known problems

None open in `OPEN_BUGS.md`. Deferred work is in `TODO.md` (walls committed before this milestone carry no home
level and are not replaced; after a delete stops partway through a chunk holding walls and regions, the kept counts
report deleted walls as kept; the guide `SKILL.md` is near the cap).

### Commits

On `m25-multilevel` (`git log main..m25-multilevel`): `3308a05`, `92050d7` (plan); `795a265`, `5fd15d0`, `bcc4b6d`,
`b34f764`, `b750800`, `919785a`, `5a54897`, `bd4688c` (failing tests first); `6f300d9`, `a1a5d5d`, `0bd3bc4`,
`66f3a86`, `43f2490`, `4e03694` (features and guide skill); `fa28944`, `4b1774e`, `26658ab`, `fe985ac`, `9b36223`,
`409108a`, `b1df30e`, `2ab3bb6`, `69a644e` (the bugs the full runs found); `54c5d1c` (README, progress and TODO);
`f0f132b`, `2cbb9f0`, `e6dfdcd`, `34d6748` (the review bugs); and the docs commit that brings this file, `TODO.md`
and the guide reference up to date after the final review.

## Markup backlog

### Commits

`e3808f1` to `6ce5e8e` on branch `markup-backlog` (26 commits, both ends included), then the docs commit that brings
this range up to date.

Design: `specs/2026-12-20-markup-backlog-design.md`; plan: `plans/2026-12-20-markup-backlog.md`. The owner asked for
the backlog closed and the module release ready.

### What shipped

- `map_commit` reads its deleted and kept counts from the scene after the delete loop, finished or failed, and its
  note says so.
- `map_check`: a left-open opening's cells stay open only against its own run near the opening (half the opening plus
  two raster cells, wrapping across the start of a run whose ends lie within the weld distance), so a hairpin or a
  second run still blocks them; a gap narrower than one cell at a room corner opens the room, on one closed run or on
  separate runs welded at the corner (a welded run gets the band past the corner); the loose-end and flood fill scans
  use a box prefilter, an end index and inline neighbours, checked against brute-force oracles.
- `map_auto_walls` and auto walls say whether a background image is missing (with the HTTP status), cannot be decoded
  or could not be loaded.
- Tool handlers sit in their tool literals; `closeupDirection` is named; `thin.js` shares its pad helpers; the
  detector's options and edge cases have tests; `package.json` states the Node floor; the PNG helper's CRC and the
  `map_edit` store have tests; the `map_commit` approval buttons have e2e tests; the repository and every checkout
  keep LF line endings.

### Readings

- Detector cost (`debug/dumps/markup-backlog-readings.md`): a 2,048 by 2,048 synthetic map of 16 by 16 rooms,
  `spacePx` 32, three runs on Node v26.11.1. Median whole `detectRuns` 555.5 ms (555.5, 860.5, 508.0); the slowest
  stage is `closeMask` + `openMask` at 308.7 ms, then `traceSkeleton` + `simplifyPolyline` 71.5 ms and `thin` 66.1 ms.
  Under the plan's 1,000 ms threshold for a user-visible cost, so the per-pixel allocation item left `TODO.md`.
- Guide room after LF: served `SKILL.md` 7,763 bytes (237 under Wiretap's 8,000-byte `read_skill` cap),
  `reference.md` 7,563 bytes (437 under it). `.gitattributes` keeps every checkout LF, so the served size equals the
  committed size.
- Live run on Foundry (`debug/dumps/markup-backlog-live.json`): a second `map_commit` whose delete stopped after 2 of 3
  documents (`WRITE_NOT_APPLIED`) returned `deleted` 2 and `keptRegions` 1, matching the scene; the hairpin room
  read `sealed` 1; auto walls on a missing background returned "The background image is missing (HTTP 404)" and
  on a file that is not an image "The background image could not be decoded".

### Tests (2026-12-20)

- Unit: `npm test`, 46 test files, 408 tests, all pass. `npx eslint src tests scripts`: no findings.
- e2e: `npx playwright test tests/e2e/commit.spec.js` after its last change, 10 tests, all pass (the one e2e file the
  backlog changed).
- `npm run build` and `npm run check:release` pass.

### Known problems

`OPEN_BUGS.md` holds the e2e server reuse race (harness). The two bugs fixed here and the corner gap are in
`CLOSED_BUGS.md`. `TODO.md` holds three owner decisions (grids, lights, answer keys) and the tight-turn case of
`map_check`.

## Release pipeline

Design: `docs/specs/2026-12-20-wiretap-release-design.md` in the Wiretap repository.

### What was built

- `.github/workflows/release.yml`: a version tag `v<version>` on `main` runs lint, the unit tests, the build and the
  release check on Linux, stages and zips the module and publishes `wiretap-markup.zip` and `module.json`. A manual
  run does the same without publishing and keeps the zip as the artifact `wiretap-markup-dry-run`.
- `scripts/stage-release.mjs` holds the list of files a release ships (`RELEASE_FILES`, `NOTICE.md` among them).
  `scripts/lib/releaseStage.mjs`, `tests/unit/releaseStage.test.js` and `tests/unit/noPersonalPaths.test.js` are the
  same files as in Wiretap: change the copies together.
- `module.json`: Foundry 14.370 as the minimum and verified build, the licence address, and Wiretap 1.0.0 as the minimum
  with its manifest address, so Foundry can install it. `CHANGELOG.md` supplies the release notes.
- `tests/unit/releaseFiles.test.js` checks the list against the manifest and the folders that must not ship.

Dry run (measured, run 51494678923 on `main` at `ac15e27`, started by hand, nothing published): every step passed, with 49
unit test files green on Linux. The zip holds 9 files, `module.json` at its root and nothing from `src/`, `tests/` or
`docs/`.
