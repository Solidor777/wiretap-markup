# Reference

## map_edit ops

Every point is an integer scene position inside the canvas; numbers are rounded. A failed op refuses the whole call and
the message starts `ops[<index>]`. Opening offsets are distances along the run from its first point.

- `add`: fields `points` (4 or more numbers), `kind` (`wall`, `fence`, `curtain`; default `wall`). New run `r<n>`;
  returns its id in `created`.
- `delete`: fields `id` (run or opening). Removes the run with its openings, or the opening.
- `move`: fields `id`, `at` (0 to count-1), `points` (2 numbers). Replaces point `at`; openings re-project, refused when
  one moves more than half a space (`OPENING_DISPLACED`) or two then overlap (`OPENING_OVERLAP`).
- `insert`: fields `id`, `at` (0 to count), `points` (2 numbers). Inserts a point before index `at`; openings re-project
  as for `move`.
- `split`: fields `id`, `at` (1 to count-2). Cuts the run at an inner point into two runs sharing it; the new run's id
  is in `created`; refused through an opening; a run of two points has no inner point, so `insert` one first.
- `join`: fields `id`, `with`. Joins the run `with` onto `id` at their nearest ends, reversing one when needed; refused
  for different kinds.
- `set`: fields `id`, `kind`; windows also `style`, `spaces`, `inside`. On a run: changes its kind (refused when an
  opening kind does not fit). On an opening: changes its kind; a kind other than `window` clears `style`, `spaces`,
  `inside`.
- `opening`: fields `id` (run), `points` (4 numbers: both ends, within half a space of the run), `kind` (default
  `unknown`); windows also `style`, `spaces`, `inside`. New opening `o<n>` of at least 1 px that overlaps no other
  opening; returns its id in `created`.

Opening kinds by run kind: `wall`: unknown, door, secret, window, gap. `fence`: unknown, door, gap. `curtain`: unknown,
gap. `style`: `clear` or `closeup`. `spaces`: 0.25 to 20. `inside`: [x, y].

Refusal codes: `OP_INVALID` (an `op` name not in the list), `POINTS_INVALID` (`points` is not the right count of finite
numbers, or an opening is under 1 px), `POINT_OUTSIDE`, `ID_UNKNOWN`, `INDEX_INVALID`, `KIND_INVALID`, `KIND_MISMATCH`,
`FIELD_INVALID` (also a field an op does not know, such as `kinds`), `OPENING_OFF_RUN`, `OPENING_OVERLAP`,
`OPENING_DISPLACED`, `SPLIT_THROUGH_OPENING`.

The result is `{ applied, created, runs, openings }`.

## map_check

Result: `{ issues, counts, insideSet, more, windowStyle }`. `issues` holds at most 40 rows in the order below; `counts`
counts every row of each kind; `more` is true when rows were left out; `insideSet` is the number of windows that
received an `inside` point.

- `["unknown", openingId]`: The opening still has the kind `unknown`; the commit refuses it.
- `["loose", runId, x, y]`: A run end nothing meets: join it to another wall, move it onto one, or leave it if it is an
  open end on purpose.
- `["unhosted", openingId]`: An opening that sits at a loose end of its run, so it is not set in a wall.
- `["sealed", x, y, spaces]`: A room, with its area, that stays closed even with every door open: it has no way in.
- `["leak", openingId]`: A door or window whose two sides are still joined with every door and window shut: the room
  leaks around it.
- `["inside", openingId, x, y]`: The check set this window's `inside` point at the given position.

## Walls the commit writes

Every wall is on the chosen level (`levels: [levelId]`) and carries `flags['wiretap-markup']`: `{ run: <run id> }`, plus
`opening: <opening id>` for door and window walls. A run is cut at its openings and at its bends: one wall per straight
piece. Foundry values: 20 blocks, 0 passes, 30 passes within the threshold distance.

| Piece | move | sight | light | sound | door |
|---|---|---|---|---|---|
| `wall` run | 20 | 20 | 20 | 20 | 0 |
| `fence` run | 20 | 0 | 0 | 0 | 0 |
| `curtain` run | 0 | 20 | 20 | 0 | 0 |
| `door` (run kind's values) | as the run | as the run | as the run | as the run | 1 |
| `secret` door (run kind's values) | as the run | as the run | as the run | as the run | 2 |
| `gap` | no wall | | | | |
| `window`, `clear` | 20 | 0 | 0 | 0 | 0 |
| `window`, `closeup`, no inside point | 20 | 30 | 30 | 0 | 0 |
| `window`, `closeup`, with inside point (two walls on one line) | 20 | 0 | 0 | 0 | 0 |
| (the second wall of that pair, one-sided) | 0 | 30 | 30 | 0 | 0 |

A close-up wall carries a threshold for sight and light of `spaces` times the scene's distance per space (the window's
own `spaces`, else 1 for a window no wider than a space and 2 for a wider one). The one-sided wall's direction is chosen
so sight passes from the inside point's side and is blocked looking in beyond the threshold. A window with no `style`
follows the Default window style (`closeup` setting: close-up; otherwise clear); under `mixed` the commit refuses a
window with no `style`.

## map_commit

Arguments: `userAsked`, `removeOtherWalls`, `reason` (1 to 500 characters, shown to the user with the delete approval).
Result: `{ created, deleted, keptModule, keptOther, progress }`, plus `deleteError` and `note` when the delete was
refused or failed (the scene then holds the old and the new walls); `deleteError` starts with Wiretap's code, such as
`APPROVAL_DENIED` (the user said no) or `GATE_DENIED` (Always deny is set), and is cut to 160 bytes. The commit removes
only hand-made walls set to this level alone (a scene with more than one level); walls with no level, with every level
of the scene or with several levels apply to other levels too and stay. The ask counts the hand-made walls set to this
level alone plus the walls that apply to every level (no level set, or every level of the scene set; on a one-level
scene that is every wall set to the level), not walls set to only some of the levels. Refusal codes: `DRAFT_EMPTY`,
`OPENING_UNCLASSIFIED`, `WINDOW_STYLE_NEEDED`, `OTHER_WALLS_ASK`, `COMMIT_FAILED`.
