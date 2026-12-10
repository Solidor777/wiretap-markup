---
name: wiretap-markup
description: Use when the user wants walls, doors or windows marked up on a Foundry VTT scene map through Wiretap.
---
# Marking up a map

Tools (all take optional `scene`, default the viewed scene, and `level`, default the scene's initial level; one
level per call):

- `mcp__wiretap__wiretap-markup__map_view`: one PNG of the level from Wiretap's core view, with its lattice. `area`:
  `whole`, `nw`, `ne`, `sw`, `se`, or `region` [x, y, width, height]. `overlay`: `draft` (default: the level's
  runs, openings and links with their ids), `walls` (core's numbered walls) or `none`. The text is core's:
  `overlays` and `legend` (each number drawn, with the id of its wall).
- `mcp__wiretap__wiretap-markup__map_edit`: small edits to the draft by id (table below).
- `mcp__wiretap__wiretap-markup__map_check`: likely mistakes by id, plus `windowStyle`. Row kinds: reference.md.
- `mcp__wiretap__wiretap-markup__map_commit`: writes the draft to the scene as walls, and its links as regions.
- `mcp__wiretap__wiretap-markup__map_auto_walls`: Only when the user asks for auto walls: finds walls in the
  background, shows the GM a confirmation dialog and places rough walls the GM finishes by hand.
  Never the start of your own markup. Pass `timeoutMs: 300000` so the GM has time to answer.

Every position is in scene pixels, the numbers in the view's margin labels (the canvas including its padding). One space
is the scene's grid size in pixels. Maps are treated as gridless.

## What is a wall

- A wall blocks sight and movement: building walls, palisades, cave and cliff faces. Run kind `wall`.
- A low fence or railing blocks movement only: run kind `fence`. A curtain blocks sight and light only: `curtain`.
- Not walls: furniture, rugs, trees, water, floor patterns, pillars, the map border.
- Trace the middle of the drawn wall. Walls that meet share an end point.
- Doors and windows are openings set in a wall (an opening is a stretch along a run). A gap with no door is floor:
  opening kind `gap`. A secret door (`secret`) is never guessed from the picture: only when the user says so.
- Opening kinds by run kind: `wall` takes `unknown`, `door`, `secret`, `window`, `gap`; `fence` takes `unknown`,
  `door`, `gap`; `curtain` takes `unknown`, `gap`. A new opening starts as `unknown`; the commit refuses
  while any is `unknown`.

## Order of work

1. `map_view` the whole map, then trace each wall with `map_edit` `add` ops, a few runs per call.
2. `map_view` with the draft overlay, then each of the four quarters.
3. Zoom on every opening: `map_view` with a small `region` around it before deciding its kind. Skipping the zoom
   misses doors.
4. Fix with small `map_edit` calls. Never resend the whole answer.
5. `map_check`, and run it again after fixes, until each remaining row is a deliberate choice (for example a loose
   end that is an open end on purpose).
6. Back up the scene with Wiretap's `backup_documents` (the scene's uuid; walls and regions are part of the scene).
7. `map_commit`.

The draft lives in the GM's browser until a page reload; commit to keep it. There is one draft per level: the level
named in the call is its home level. Edit ids: runs `r1`, `r2`; openings `o1`, `o2`; links `k1`, `k2`.

## Several levels

1. Draft each level with `map_edit` (pass its `level`), following the order of work above.
2. Run `map_check` on each level. With drafts of two or more levels held, it adds `shared` rows: a run of this
   draft and a run of another level's draft that lie on each other within the Merge tolerance.
3. For each `shared` row, keep one run, `set` its `levels` to hold both levels (or `["all"]`), and `delete` the
   other run from the other level's draft (`map_edit` with that `level`).
4. Add stairs and ladders with `link` ops, listing the levels each joins; check again for `link-levels` and
   `link-wall` rows.
5. Back up the scene, then `map_commit` each level.

- `levels` on `add` or `set` is a list of level ids that holds the home level, or `["all"]` for every level.
  Without it a run stands on its home level only.
- A shared run lives in its home level's draft: only that level's commit writes, replaces or removes its wall, which is
  one wall listing the run's levels. Never draw it again on another level: committing a duplicate run makes a second
  wall.
- Each link becomes a region on its levels that moves tokens between them. Only its home level's commit replaces it.
- Hand-made walls and regions are never deleted by a commit (`removeOtherWalls` aside, below).
- Merge tolerance is a module setting the GM sets, in grid spaces (default 0.5): how close two runs must lie for a
  `shared` row.

## map_edit ops

`ops` is a list (1 to 100), applied in order, all or none. Each op has `op` and:

- `add`: `points` [x1, y1, x2, y2, ...] (two or more points), `kind` (`wall` default, `fence`, `curtain`) and
  optional `levels`. Makes a run.
- `delete`: `id` of a run, an opening or a link.
- `move`: `id` of a run or a link, `at` (index of the point, from 0), `points` [x, y]. Openings follow the run.
- `insert`: `id` of a run or a link, `at` (index the new point takes), `points` [x, y].
- `split`: `id`, `at` (index of an inner point both halves share). Refused through an opening.
- `join`: `id` (run kept), `with` (run absorbed); same kind; the nearest ends meet.
- `set`: `id` of a run with `kind`, `levels` or both; of an opening with `kind` and, for a `window`, `style`,
  `spaces`, `inside`; of a link with `kind`, `levels` or both.
- `opening`: `id` of the run, `points` [x1, y1, x2, y2] (the two ends of the opening, on the run), `kind` (default
  `unknown`), and for a window `style`, `spaces`, `inside`.
- `link`: `points` (the outline, three or more points), `levels` (the two or more level ids it joins), `kind`
  `stairs` (default, walked) or `ladder` (climbed). Makes a link.

Window fields: `style` is `clear` or `closeup`; `spaces` is the close-up distance in spaces (0.25 to 20); `inside` is
one scene point [x, y] on the inside of the window.

## Windows

- `clear`: movement is blocked; sight and light pass. `closeup`: movement is blocked; sight and light pass only within
  `spaces` (default 1 for a window no wider than a space, else 2).
- What the user says always wins. With no instruction, use the Default window style setting, which `map_check`
  returns as `windowStyle`: `clear`, `closeup` or `mixed`. Under `clear` or `closeup` a window with no `style`
  follows it.
- Under `mixed` you decide each window and must set `style` on every one (the commit refuses otherwise). Rule of thumb
  for an outdoor scene with a building in it (a farm with a house): block sight looking in beyond 1 space for a small
  window and 2 for a large one (`closeup` with `spaces`), and leave it clear looking out. For that, the window needs an
  `inside` point; `map_check` finds it for a window with one enclosed side, or set it yourself.

## Existing walls

- `map_commit` replaces only the walls and regions an earlier commit of the same home level wrote, and keeps
  hand-made walls and regions.
- Walls placed by auto walls count as hand-made walls: `map_commit` keeps them and counts them toward the 20.
- Remove hand-made walls (`removeOtherWalls: true`) only when the user tells you to. Walls that apply to every level (no
  level set, or every level of the scene set) and walls set to several levels are never deleted. On a scene with one
  level, a wall set to that level applies to every level.
- With more than 20 hand-made walls on the level, ask the user before committing, then pass `userAsked: true`. Walls
  that apply to every level (no level set, or every level of the scene set) count toward the 20; walls set to only
  some of the levels do not. A scene with one level has no other levels, so its walls set to that level count.
- Replacing walls is a delete under Wiretap's Map deletes permission: pass a `reason` the user will read. Under Always
  deny the commit creates the new walls and keeps the old ones: tell the user to change the setting, and do not commit
  again until they have.
