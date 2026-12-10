# TODO

Deferred work only. Bugs are in `OPEN_BUGS.md`. The code holds no `TODO:` marker.

## Features

- Square and hex grid support (the module is built for gridless maps).
- Lights, as a separate module.
- Answer keys and automatic scoring from walls the owner corrected.

## map_commit and the draft model

- `outsideDirection` in `src/commit/wallData.js` returns the side of the inside point; a name such as
  `closeupDirection` would fit.
- The `handler: null` placeholder in each tool file, set after the object: write `handler` in the literal.

## The background

- An unreadable background image gives `BACKGROUND_UNREADABLE` for any decode failure; there is no code for a missing
  file versus a corrupt one.

## Several levels

- Walls `map_commit` wrote before multi-level support carry no home level in their flag, so no commit replaces them: a
  commit adds a new set beside them, and the GM deletes the old ones by hand. They are not migrated.
- When one delete chunk that holds both walls and regions fails, the result counts the deleted walls as kept, and the
  note says the old walls and regions are kept although some are gone.
- The `map_commit` description says "stair regions"; ladders are regions too.
- The guide `SKILL.md` has about 122 bytes of room under Wiretap's 8,000-byte `read_skill` cap; the size served
  depends on the checkout's line endings (CRLF), so a small addition or a CRLF checkout can push it over.

## Detector

- `thin.js` repeats the pad and unpad loops; `traceSkeleton` runs `dropSimplePixels` on input that is already thin.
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
- `tests/e2e/walls.js` `viewedScene` comment says Foundry deletes placeables only on a drawn canvas; on 14.370
  `multilevel.spec.js` deletes walls and regions on a scene that is not drawn. Correct the comment.
- `tests/unit/definitionSize.test.js` names its 160-character constant `DESCRIPTION_MAX_CHARS`; in Wiretap that 160 is
  `DESCRIPTION_TARGET_CHARS` (the first description warning) and `DESCRIPTION_MAX_CHARS` is 240 (`shared/budgets.js`).
