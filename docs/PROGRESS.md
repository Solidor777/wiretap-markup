# Progress

## M1: map markup add-on

Status: the tools, the detector and the guide skill are built and tested. Every bug in the bug list is fixed and listed
in `CLOSED_BUGS.md`. The by-eye comparison of the draft against tracing without it (the measuring step the owner
asked for) is pending the owner's go-ahead.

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

- Unit: `npm test`, 35 test files, 249 tests, all pass.
- e2e: `npx playwright test`, 14 tests, all pass.
- `npm run eslint`: 0 errors, 0 warnings.
- Wiretap's own `npm test`: 176 test files, 3649 passed and 3 skipped.
- Both release checks pass.

### The comparison

Not run. It waits for the owner's go-ahead (see `TODO.md`). Its results will be added here.

### Known problems

None open in `OPEN_BUGS.md`. Deferred work is in `TODO.md`.
