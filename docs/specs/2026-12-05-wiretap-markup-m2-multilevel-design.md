# Markup milestone 2 — Multi-level maps: design

Date: 2026-12-05. Status: approved by the owner (2026-12-05; section 8 calls confirmed 2026-12-10). Third of four
milestones agreed in the 2026-12-05 Wiretap brainstorm. Depends on Wiretap's milestone 1 (`view_scene` and the add-on
drawing layer `ctx.core.viewScene`). Execution method: parallel (`parallel-subagent-development`) in two phases. Phase
1: agents write every failing test of the milestone (unit and e2e), and each test is run and shown to fail. Phase 2:
agents do all the work. Then every test runs together. Several agents may run at once, but all in the same phase.

## 1. Intent

The markup tools work on one level at a time (each level's own background, draft and walls). The owner's maps have
several floors, and two things are missing:

- **Stairs and ladders between levels.** Foundry v14 moves a token between levels through a region set to several
  levels with a "change level" behaviour (`client/data/region-behaviors/change-level.mjs`): a token entering it is
  asked which level to go to; the behaviour lists the movement actions that trigger it.
- **Walls shared across levels.** An outer wall running through every floor is committed as a separate copy per level
  today.

And map viewing moves into Wiretap core (owner option B), so markup's `map_view` becomes a thin tool.

Success: the agent marks stairs between the ground floor and the cellar, marks the outer walls as shared by every
floor, commits, and a token walking onto the stairs is offered the other level; a re-commit replaces only the tool's
own walls and regions.

## 2. Goals, non-goals, anti-goals

Goals:

- G1. `map_view` draws through Wiretap's `view_scene` with the draft as an add-on layer; markup's own renderer is
  removed.
- G2. Level links: a new draft shape for stairs (walk) and ladders (climb), committed as regions with the change-level
  behaviour, drawn, checked and replaced like the tool's walls.
- G3. Shared walls: a draft run can be marked as on several levels or every level and is committed as one wall with
  those levels.
- G4. `map_check` suggests merges: runs that sit in the same place in the drafts of several levels.

Non-goals: detecting stairs from the image; elevation-based levels; changes to auto walls beyond the shared-wall
rules it must respect.

Anti-goals: a re-commit that deletes walls or regions the GM made by hand; a shared wall copied per level.

## 3. Constraints

- The module's public-surface rule: `src/` imports nothing from Wiretap; it uses the plugin API and `ctx.core`.
- The existing commit rules: hand-made walls (auto walls included) are never deleted without `removeOtherWalls`;
  walls on every level or several levels are never deleted today and this milestone changes that only for walls the
  tool itself marked.
- Wiretap's write permissions apply (creating regions and walls is free; deletes ask under `mapDeletes`).

## 4. Approaches considered

- Shared walls: (A) the agent marks them; (B) `map_check` finds matches across level drafts. The owner chose both.
- Level links as draft shapes (chosen) versus a separate tool writing regions directly: the draft keeps one
  check-then-commit flow and one replacement rule.

## 5. Decided by the owner

- Stairs and ladders are marked by the agent by eye; no detection.
- Shared walls: A and B.
- View option B.

## 6. The design

### 6.1 `map_view` on core

- `map_view` keeps its arguments; it calls `ctx.core.viewScene` with the matching overlays and a `draw` callback
  that paints the draft (runs, openings, links, ids). `src/view/render.js` and the lattice code leave markup.
- The `walls` overlay is core's.

### 6.2 Level links

- Draft shape `link` `{ id k<n>, points (polygon, 6 or more numbers), levels (two or more level ids), kind
  ('stairs' | 'ladder') }`. New ops: `link` (add), and the existing `delete`, `move`, `insert`, `set` extended
  to links.
- `map_check` rows: `link-levels` (fewer than two levels, or a level the scene does not have), `link-wall` (the
  outline crosses a committed or drafted wall).
- `map_commit` creates one region per link: shape the polygon, `levels` the link's levels, one behaviour of type
  `changeLevel` with `movementActions` `walk` for stairs and `climb` for ladders; flags mark it as the tool's
  (`source`, link id). A re-commit deletes the tool's own regions on those levels and creates the new ones (delete
  asks under `mapDeletes`, as for walls). Regions the GM made are never touched.
- `map_view` draws links in their own colour with their ids.

### 6.3 Shared walls

- Runs gain `levels`: absent (this level only), a list of level ids, or `all`. The `set` op changes it.
- Commit writes one wall per piece with `levels` set from the run. The tool's own shared walls are replaced on
  re-commit from any of their levels; a shared wall is owned by the draft that last committed it (flag), and committing
  another level's draft that does not hold it leaves it alone.
- Hand-made shared walls keep today's rule: never deleted.

### 6.4 Merge suggestions

- When drafts exist for two or more levels of the scene, `map_check` adds `shared` rows: pairs of runs on different
  levels whose points match within the merge tolerance, suggesting a
  `set` of `levels` on one and a `delete` of the other. Bounded like the other rows.
- The merge tolerance is a module setting (owner, 2026-12-10): a number of grid spaces, default 0.5, measured with the
  scene's grid size (gridless scenes keep one). The guide skill names the setting.

### 6.5 Guide skill and docs

- The guide skill: the order of work across levels (draft each level, run `map_check`, merge shared walls, add
  links, commit), the link op, the shared-wall rules.
- README, PROGRESS, TODO of this repository; the `wiretap:wiretap-markup` skill.

## 7. Tests and acceptance

- Unit: link ops and their codes; check rows (`link-levels`, `link-wall`, `shared`); commit data for regions and
  shared walls; the replacement rules (own, hand-made, shared, regions); `map_view` draw callback with a mocked
  `ctx.core.viewScene`.
- e2e (written in phase 1, run after phase 2): a two-level test scene with a background per level; stairs committed as
  a region with the change-level behaviour; a shared wall committed once with both levels; re-commit replaces only the
  tool's own; `map_view` returns a picture through core.
- Acceptance: unit, build check and e2e green; Wiretap's suite green with markup installed.

## 8. Left to the builder

- Region shape details in v14 (polygon shape data), the behaviour's other fields, how ownership of a shared wall is
  flagged.
- Owner-confirmed calls (2026-12-10): the merge tolerance is a module setting (see 6.4), default 0.5 grid spaces; a
  shared wall is owned by its home level (section 9).

## 9. Settled after the builder check

- **Milestone order.** Wiretap's milestone 1 lands first; this plan is written after it and codes against
  `ctx.core.viewScene` and `ctx.core.viewNumbers` as built.
- **Home level (call).** A link or shared run lives in the draft of the level it was drawn on, its home level. Only a
  commit of the home level's draft creates, replaces or removes it. The flag records the home level and the run or link
  id, so ownership is exact across drafts.
- **Levels on a run (call).** A run's `levels` must include its home level. `all` is committed as Foundry's
  every-level form (no levels set) with the tool's flag; the flag, not the levels value, tells the tool's walls from
  hand-made ones.
- **Duplicates.** When another level's draft holds an equivalent run, `map_check`'s `shared` row suggests deleting
  it from that draft; committing it anyway makes a second wall, which the check names.
- **Checks across levels.** `link-wall` tests the outline against walls on each of the link's levels: committed walls
  plus the drafts held in memory. `shared` compares every draft held in memory for the scene.
