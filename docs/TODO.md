# TODO

Deferred work only. Bugs are in `OPEN_BUGS.md`. The code holds no `TODO:` marker.

## Pending the owner

- By-eye comparison of the draft against tracing without it (plan Tasks 14 and 15). Not run: it needs new tooling, paid
  agent sessions and copies of the owner's maps in Foundry's data folder.
- Remove `map_draft` if the owner judges, after the comparison, that it does not earn its keep. The other tools stand on
  their own.

## Features

- Square and hex grid support (the module is built for gridless maps).
- Lights, as a separate module.
- Answer keys and automatic scoring from walls the owner corrected.

## map_commit and the draft model

- `outsideDirection` in `src/commit/wallData.js` returns the side of the inside point; a name such as
  `closeupDirection` would fit.
- The `handler: null` placeholder in each tool file, set after the object: write `handler` in the literal.

## map_view and map_draft

- `map_view` and the draw step: no test for `drawView` arguments or the `visibleWalls` numbering; the wall filter for
  `shown` is duplicated.
- An unreadable background image gives `BACKGROUND_UNREADABLE` for any decode failure; there is no code for a missing
  file versus a corrupt one.
- `spacePx` in the draft handler has no unit test.

## Detector

- `thin.js` and `trace.js` duplicate `OFFSETS` and `setNeighbours`; `thin.js` repeats the pad and unpad loops;
  `traceSkeleton` runs `dropSimplePixels` on input that is already thin.
- Per-pixel allocations in `isRemovable`, `thin` and `setNeighbours` may be slow on full-resolution maps (inferred, not
  measured).
- Even window sizes round up in the ink mask; the ratio and luminance overrides, a radius of 0 or less, `isConnected`
  use, the T-junction geometry and a repeated `pruneSpurs` have no test.

## map_check

- A left-open opening holds one cell open for its middle. When the same run also crosses that cell elsewhere (an
  opening within about one cell of a tight turn of its own run), the pass is not blocked there either, so a sealed room
  can read as open by a one-cell gap.
- The loose-end and `ends.some` scans are quadratic in runs times points, and `components()` allocates an array per
  cell: a detector draft with thousands of runs may stall the GM's browser (inferred, not measured).
- No test for a secret door in the sealed and leak passes, a window that closes a room, a leak reported at a window, or
  a window with both sides enclosed or both outside.

## Tests and harness

- `commit.spec.js`: `OTHER_WALLS_ASK_LIMIT` is repeated from the product; no assertion that one approval window
  carries every old wall; the approve-for-turn and deny buttons are not e2e tested.
- `zlib.crc32` in the PNG helper needs Node 22.2 or later.
- No test that a refused `map_edit` leaves the stored draft unchanged, or that a second call extends it.
