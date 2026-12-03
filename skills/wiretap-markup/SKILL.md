---
name: wiretap-markup
description: Use when the user wants walls, doors or windows marked up on a Foundry VTT scene map through Wiretap.
---
# Marking up a map

Tools (all take optional `scene`, default the viewed scene, and `level`, default the scene's initial level; one
level per call):

- `mcp__wiretap__wiretap-markup__map_view`: one PNG of the map with a lattice. `area`: `whole`, `nw`, `ne`, `sw`, `se`,
  or `region` [x, y, width, height]. `overlay`: `draft` (default), `walls` (the scene's walls) or `none`.
- `mcp__wiretap__wiretap-markup__map_draft`: code-made first draft of long straight walls and the gaps in them. Replaces
  the working draft; writes nothing to the scene. Returns counts and `sure` (share of wall length the code is sure of).
- `mcp__wiretap__wiretap-markup__map_edit`: small edits to the draft by id (table below).
- `mcp__wiretap__wiretap-markup__map_check`: likely mistakes by id, plus `windowStyle`. Row kinds: reference.md.
- `mcp__wiretap__wiretap-markup__map_commit`: writes the draft to the scene as walls.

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
  `door`, `gap`; `curtain` takes `unknown`, `gap`. The draft's openings start as `unknown`; the commit refuses
  while any is `unknown`.

## Order of work

1. `map_view` the whole map, then call `map_draft`, unless the user or the task says to trace by hand.
2. `map_view` with the draft overlay, then each of the four quarters.
3. Zoom on every opening: `map_view` with a small `region` around it before deciding its kind. Skipping the zoom
   misses doors.
4. Fix with small `map_edit` calls. Never resend the whole answer. A weak draft (low `sure`, many low runs) can
   cost more to fix than tracing: delete its runs and trace.
5. `map_check`, and run it again after fixes, until each remaining row is a deliberate choice (for example a loose
   end that is an open end on purpose).
6. Back up the scene with Wiretap's `backup_documents` (the scene's uuid; walls are part of the scene).
7. `map_commit`.

The draft lives in the GM's browser until a page reload; commit to keep it. Edit ids: runs `r1`, `r2`; openings
`o1`, `o2`.

## map_edit ops

`ops` is a list (1 to 100), applied in order, all or none. Each op has `op` and:

- `add`: `points` [x1, y1, x2, y2, ...] (two or more points) and `kind` (`wall` default, `fence`, `curtain`). Makes
  a run.
- `delete`: `id` of a run or an opening.
- `move`: `id` of a run, `at` (index of the point, from 0), `points` [x, y]. Openings follow the run.
- `insert`: `id`, `at` (index the new point takes), `points` [x, y].
- `split`: `id`, `at` (index of an inner point both halves share). Refused through an opening. A drafted wall has
  two points, so `insert` an inner point before you `split` it.
- `join`: `id` (run kept), `with` (run absorbed); same kind; the nearest ends meet.
- `set`: `id` of a run with `kind`; or `id` of an opening with `kind` and, for a `window`, `style`, `spaces`, `inside`.
- `opening`: `id` of the run, `points` [x1, y1, x2, y2] (the two ends of the opening, on the run), `kind` (default
  `unknown`), and for a window `style`, `spaces`, `inside`.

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

- `map_commit` replaces only the walls this module made before and keeps hand-made walls.
- Remove hand-made walls (`removeOtherWalls: true`) only when the user tells you to. Walls that apply to every level (no
  level set, or every level of the scene set) and walls set to several levels are never deleted. On a scene with one
  level, a wall set to that level applies to every level.
- With more than 20 hand-made walls on the level, ask the user before committing, then pass `userAsked: true`. Walls
  that apply to every level (no level set, or every level of the scene set) count toward the 20; walls set to only
  some of the levels do not. A scene with one level has no other levels, so its walls set to that level count.
- Replacing walls is a delete under Wiretap's Map deletes permission: pass a `reason` the user will read. Under Always
  deny the commit creates the new walls and keeps the old ones: tell the user to change the setting, and do not commit
  again until they have.
