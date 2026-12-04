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
The output is outside both repositories: `C:/Users/emper/.claude/work/map-markup/comparison/report.html` and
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

The owner's ruling is in `C:/Users/emper/.claude/work/map-markup/user-words.md` (2026-12-03 evening and 2026-12-04):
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
