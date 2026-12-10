# Reference

## map_edit ops

Points are integer scene positions inside the canvas (numbers are rounded). A failed op refuses the whole call; its
message starts `ops[<index>]`. Opening offsets are distances along the run from its first point. A new id is returned in
`created`.

- `add`: `points` (4 or more numbers), `kind` (default `wall`), `levels` (optional). New run `r<n>`.
- `delete`: `id` of a run (removed with its openings), an opening or a link.
- `move`: `id` (run or link), `at` (0 to count-1), `points` (2 numbers). Replaces point `at`; a run's openings
  re-project, refused when one moves over half a space (`OPENING_DISPLACED`) or two then overlap (`OPENING_OVERLAP`).
- `insert`: `id` (run or link), `at` (0 to count), `points` (2 numbers). Inserts a point before index `at`; a run's
  openings re-project as for `move`.
- `split`: `id`, `at` (1 to count-2). Cuts the run at that inner point into two runs sharing it (the new run's id in
  `created`); refused through an opening. A run of two points has no inner point: `insert` one first.
- `join`: `id`, `with`. Joins run `with` onto `id` at their nearest ends, reversing one when needed; refused for
  different kinds.
- `set`: `id`, `kind`, `levels`; windows also `style`, `spaces`, `inside`. A run or a link: its kind, its `levels`, or
  both (a run's kind change is refused when an opening kind does not fit). An opening: its kind (an opening has no
  `levels`); a kind other than `window` clears `style`, `spaces`, `inside`.
- `opening`: `id` (run), `points` (4 numbers: both ends, within half a space of the run), `kind` (default `unknown`);
  windows also `style`, `spaces`, `inside`. New opening `o<n>` of at least 1 px, overlapping no other.
- `link`: `points` (6 or more numbers: the outline, closed back to the first point), `levels` (the level ids it joins),
  `kind` (`stairs` or `ladder`; default `stairs`). New link `k<n>`.

A run's `levels`: absent, its home level only; `["all"]`, every level of the scene; else distinct level ids of the home
level's scene (`LEVELS_INVALID` otherwise). A link's `levels`: distinct level ids (`LEVELS_INVALID` otherwise);
`map_check` reports one with fewer than two or a level the scene lacks, and the commit refuses it
(`LINK_LEVELS_INVALID`).

Opening kinds by run kind and the window fields: SKILL.md.

Codes: `OP_INVALID` (unknown `op`), `POINTS_INVALID` (`points` not the right count of finite numbers, or an opening
under 1 px), `POINT_OUTSIDE`, `ID_UNKNOWN`, `INDEX_INVALID`, `KIND_INVALID`, `KIND_MISMATCH`, `FIELD_INVALID` (also a
field the op does not know, such as `kinds`), `OPENING_OFF_RUN`, `OPENING_OVERLAP`, `OPENING_DISPLACED`,
`SPLIT_THROUGH_OPENING`, `LEVELS_INVALID`. Result: `{ applied, created, runs, openings, links }`.

## map_check

Result `{ issues, counts, insideSet, more, windowStyle }`: `issues` holds at most 40 rows in the order below; `counts`
counts every row of each kind; `more` is true when rows were left out; `insideSet` counts the windows given an `inside`
point.

- `["unknown", openingId]`: The opening's kind is still `unknown`; the commit refuses it.
- `["loose", runId, x, y]`: A run end nothing meets: join it to another wall, move it onto one, or leave a deliberate
  open end.
- `["unhosted", openingId]`: An opening at a loose end of its run, so not set in a wall.
- `["sealed", x, y, spaces]`: A room, with its area, closed even with every door open: it has no way in.
- `["leak", openingId]`: A door or window whose two sides stay joined with every door and window shut: the room leaks
  around it.
- `["inside", openingId, x, y]`: The check set this window's `inside` point there.
- `["link-levels", linkId]`: The link joins fewer than two levels or names a level the scene lacks; the commit refuses
  it.
- `["link-wall", linkId, levelId, wall]`: On that level the link's outline crosses a wall that blocks movement: a
  committed wall by its id, or a drafted run as `<home level>:<run id>`. Move the outline off the wall.
- `["shared", runId, levelId, otherRunId]`: Another level's draft holds a run of the same kind lying on this one, every
  point of each within the Merge tolerance (grid spaces, default 0.5) of the other. Keep one: `set` its `levels` to hold
  both levels, and `delete` the other from its draft. Committing both makes two walls. Only the drafts held in memory
  are compared.

## Walls the commit writes

Each wall stands on its run's levels: the home level alone (`levels: [levelId]`) for a run with no `levels`, the run's
list, or no level set (Foundry's every-level form) for `["all"]`; a shared run is written once, never per level. Every
wall carries `flags['wiretap-markup']` `{ home: <home level id>, run: <run id> }`, plus `opening: <opening id>` on door
and window walls. A run is cut at its openings and bends: one wall per straight piece. Foundry values as
move/sight/light/sound (20 blocks, 0 passes, 30 passes within the threshold distance); door 0 unless stated:

- `wall` run 20/20/20/20; `fence` run 20/0/0/0; `curtain` run 0/20/20/0.
- `door` (door 1) and `secret` door (door 2): the run's values. `gap`: no wall.
- `window` `clear`: 20/0/0/0. `closeup` with no inside point: 20/30/30/0. `closeup` with an inside point: two walls on
  one line, 20/0/0/0 and a one-sided 0/30/30/0.

A close-up wall's sight and light threshold is `spaces` times the scene's distance per space (the window's own `spaces`,
else 1 for a window no wider than a space and 2 for a wider one). The one-sided wall faces so sight passes from the
inside point's side and is blocked looking in beyond the threshold.

## Regions the commit writes

Each link becomes one region named `Stairs k<n>` or `Ladder k<n>`: one polygon shape (the link's outline), the link's
`levels`, and one `changeLevel` behaviour with `movementActions` `walk` for `stairs` and `climb` for `ladder`. Every
region carries `flags['wiretap-markup']` `{ home: <home level id>, link: <link id> }`.

## map_commit

Arguments: `userAsked`, `removeOtherWalls`, `reason` (1 to 500 characters, shown to the user with the delete approval).
Result: `{ created, deleted, keptModule, keptOther, regionsCreated, regionsDeleted, keptRegions, progress }`; the first
four count walls, the region fields count regions. When the delete was refused or failed it adds `deleteError` and
`note`: a failed delete may already have removed some old walls and regions, and the counts cover only the delete
chunks that finished. `deleteError` starts with Wiretap's code, such as
`APPROVAL_DENIED` (the user said no) or `GATE_DENIED` (Always deny is set), and is cut to 160 bytes.

A commit replaces the walls and regions whose flag names its level as home, on whatever levels they stand; those of
another home level and hand-made regions stay. Hand-made walls stay too, except that `removeOtherWalls` removes the ones
set to this level alone (a scene with more than one level); walls with no level, every level of the scene or several
levels apply to other levels and stay. The ask counts the hand-made walls set to this level alone plus the walls
applying to every level (no level set, or every level of the scene set; on a one-level scene, every wall set to the
level), not walls set to only some levels. Walls placed by auto walls count as hand-made walls, in the ask and for
`removeOtherWalls`.

Codes: `DRAFT_EMPTY`, `OPENING_UNCLASSIFIED`, `WINDOW_STYLE_NEEDED`, `LEVELS_INVALID` (a run names a level the scene
lacks), `LINK_LEVELS_INVALID` (a link joins fewer than two levels of the scene), `OTHER_WALLS_ASK`, `COMMIT_FAILED`.
