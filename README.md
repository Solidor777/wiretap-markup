# Wiretap Markup

A Foundry VTT v14 add-on for [Wiretap](https://github.com/Solidor777/wiretap). It gives an AI agent five tools to mark
up a scene map with walls, doors, windows, and the stairs and ladders between its levels: the agent traces the map
with the tools. Auto walls gives a GM a rough
start by hand: a button, a macro and an agent tool find the long straight walls in the level background and, after a
confirmation dialog, place them for the GM to finish.

Every tool runs in the GM's browser through Wiretap's plugin API. Nothing runs on a server of its own.

## Requirements

- Foundry VTT v14, build 14.370 or later.
- The Wiretap module, version 1.0.0 or later, enabled in the world.
- A GM user signed in to the world: the tools run in the GM's browser and are not offered without one.
- `wiretap-markup` listed in Wiretap's **Risk gate: plugin modules** setting (id `allowedPluginModules`). Until it is
  listed, Wiretap hides this module's tools and its guide skill from agents.

## Install

1. In Foundry, open **Add-on Modules**, choose **Install Module** and paste the manifest URL:
   `https://github.com/Solidor777/wiretap-markup/releases/latest/download/module.json`.
   To run from a clone: `npm ci` then `npm run build`.
2. Enable **Wiretap** and **Wiretap Markup** in the world.
3. Add `wiretap-markup` to Wiretap's **Risk gate: plugin modules** setting (id `allowedPluginModules`).

## The tools

Wiretap lists each tool as `wiretap-markup__<name>` (Claude Code shows `mcp__wiretap__wiretap-markup__<name>`). Every
tool takes optional `scene` (a scene id; default the viewed scene) and `level` (a level id; default the scene's
initial level). One level is worked per call, and auto walls reads only that level's background image.

- `map_view`: arguments `area` (`whole`, `nw`, `ne`, `sw` or `se`) or `region` (`[x, y, width, height]` in scene
  pixels), not both; `overlay` (`draft` by default, `walls` or `none`). It draws through Wiretap's core scene view
  (the renderer of Wiretap's `view_scene`), so its result is core's: one PNG of the level background with a labelled
  lattice, and core's text `{ scene, level, region, scale, overlays, legend }`. The `draft` overlay paints the level's
  runs, openings and links with their ids; `walls` is core's numbered walls overlay, with the legend mapping each
  number to its wall id. Tiles are not drawn.
- `map_edit`: arguments `ops`: 1 to 100 edit operations, applied in order, all or none (the guide skill lists them).
  Result: `{ applied, created, runs, openings, links }`.
- `map_check`: arguments `scene` and `level` (both optional). Result: `{ issues, counts, insideSet, more, windowStyle
  }`: likely mistakes by id, and the level rows below. Sets the inside side of windows it can place.
- `map_commit`: arguments `userAsked`, `removeOtherWalls`, `reason` (1 to 500 characters). Writes the draft as walls
  and its links as regions. Result: `{ created, deleted, keptModule, keptOther, regionsCreated, regionsDeleted,
  keptRegions, progress }` (the first four count walls), plus `deleteError` (starting with Wiretap's code, such as
  `APPROVAL_DENIED` or `GATE_DENIED`) and `note` when the old walls and regions could not be deleted.
- `map_auto_walls`: arguments `region` (`[x, y, width, height]` in scene pixels; the whole scene rectangle by
  default) and `timeoutMs` (1,000 to 600,000: the time the GM has to answer the dialog). Result: `{ placed, replaced,
  gaps }` plus `deleteError` and `note`, or `{ cancelled: true }` when the GM cancels. Call it only when the user
  asks for auto walls; an agent marking up a map on its own traces with the other tools.

Every refusal is an error whose text starts with a code, such as `NO_BACKGROUND: The level has no background image.`.
Positions are Foundry scene pixels: the canvas including its padding, the numbers wall documents store.

## Several levels

There is one draft per level of a scene, held in the GM's browser. The level a draft belongs to is the home level of
everything in it.

- **Stairs and ladders:** the `map_edit` op `link` marks an area where tokens change level: `points` (the outline,
  three or more points), `levels` (the two or more level ids it joins) and `kind` (`stairs`, walked, the default;
  or `ladder`, climbed). Each link has an id `k1`, `k2`. `map_commit` writes each link as one Foundry region named
  `Stairs k<n>` or `Ladder k<n>`: one polygon shape, the link's levels and one `changeLevel` behaviour that acts on the
  `walk` movement for stairs and `climb` for ladders.
- **Walls on several levels:** `levels` on an `add` or `set` op lists the levels a run stands on (it must hold the
  home level), or `["all"]` for every level. Without it a run stands on its home level only. A shared run is written
  once, as one wall per piece that lists the run's levels (no level set for `["all"]`), never copied per level. Only
  its home level's commit writes, replaces or removes it.
- **`map_check` level rows:** `link-levels` (a link joins fewer than two levels or names a level the scene lacks; the
  commit refuses it), `link-wall` (on one of its levels the link's outline crosses a wall that blocks movement there,
  committed or drafted) and `shared` (a run of another level's draft held in memory has the same kind and lies on
  this run, every point of each within the Merge tolerance of the other). For a `shared` row, keep one run, set its
  `levels` to hold both levels and delete the other: committing both makes two walls. Only drafts held in the GM's
  browser are compared, not walls already committed.

## Auto walls

A rough first set of walls for when you want to finish the map by hand but want something to start with.

- **Button:** a GM sees the **Auto walls** button in the Walls controls. It runs on the viewed scene's initial level
  and the whole map.
- **Macro:**

  ```js
  await game.modules.get('wiretap-markup').api.autoWalls({ sceneId, levelId, region })
  ```

  Every option is optional. `sceneId` defaults to the viewed scene and `levelId` to the scene's initial level.
  `region` is `[x, y, width, height]` in scene pixels, clipped to the scene rectangle; the default is the whole
  rectangle. The dialog always shows: no option skips it, and other options are ignored. The result is `{ placed,
  replaced, gaps }` plus `deleteError` and `note` when the earlier auto walls could not be deleted, or `null` when
  the GM cancels the dialog. A refusal is an error whose text starts with a code such as `GM_ONLY`, `NO_WALLS_FOUND`,
  `PLACE_FAILED`, `REGION_INVALID` or `NO_BACKGROUND`.
- **Dialog:** a working notice shows while the map is read. Then the dialog names the scene and level, how many walls
  will be placed and how many walls from an earlier auto walls run will be replaced. It says that other walls stay as
  they are. **Cancel** is the default button; closing the window cancels too.
- **Openings:** a gap in a wall that the detector finds is left open: auto walls places no wall there.
- **Flag:** every wall it places carries `flags['wiretap-markup'].source = 'auto'`.
- **Second run:** it replaces only the earlier auto walls of the level, or only those inside `region` when you give
  one (both ends inside the region, edges included). Hand-made walls and walls `map_commit` wrote are never changed
  or deleted, and `map_commit` treats auto walls as hand-made walls.

## The guide skill

The module registers the skill `wiretap-markup__markup`. An agent reads it with Wiretap's `read_skill` tool, and a
`claude` started from Wiretap's terminal finds it in the skill folder. It covers what counts as a wall, door or
window, the order of work, the `map_edit` operations, the window rules, the existing-wall rules, and the work across
levels: stairs, ladders and shared walls.

## Settings

**Default window style** (world setting, GM only): `Clear`, `Close-up` or `Mixed` (the default).

- Clear: movement is blocked; sight and light pass.
- Close-up: movement is blocked; sight and light pass only within a distance.
- Mixed: the agent decides each window. For a building inside an outdoor scene it blocks sight looking in and leaves it
  clear looking out.

What you tell the agent always wins over the setting.

**Merge tolerance** (world setting, GM only): in grid spaces, 0 to 5, default 0.5. How close two runs on different
levels must lie for `map_check` to suggest one shared wall (a `shared` row). It is measured with the scene's grid
size in pixels.

## Permissions

The agent tools write through Wiretap, so Wiretap's permission settings apply to them:

- The Auto walls button and the macro are the exception: they write as the GM directly, with Foundry's own scene
  calls. The agent tool `map_auto_walls` writes through Wiretap: it always shows the dialog, and replacing earlier
  auto walls falls under **Map deletes**, like the other deletes below.
- Creating walls and regions never asks: Wiretap's write permissions never ask for a create (other gates such as
  `allowUserWrites`, `allowFileUpload` and `allowMacroExecution` can still refuse), and **Map changes** covers
  updates and replaces only, so neither setting stops `map_commit` from creating walls or regions. Deleting the old
  walls and regions falls under **Map deletes** (Ask by default). `map_commit` passes a `reason` that the approval
  window shows.
- Every wall `map_commit` writes carries `flags['wiretap-markup'] = { home: <home level id>, run: <run id> }`, plus
  `opening: <opening id>` on door and window walls; every region it writes carries `{ home: <home level id>, link:
  <link id> }`. A later commit of a level replaces only the walls and regions whose flag names that level as home, on
  whatever levels they stand. Walls and regions of another home level stay. Hand-made walls (auto walls included) and
  hand-made regions are never deleted, except hand-made walls the user asked to remove (`removeOtherWalls`, below).
  Walls committed before multi-level support carry no home level: a commit leaves them, so delete them by hand.
- With more than 20 hand-made walls on the level, the commit refuses until the user has been asked. Walls set to that
  one level and walls that apply to every level (no level set, or every level of the scene set) count; walls set to
  only some of the levels do not. Walls that apply to every level and walls set to several levels are never deleted
  by `removeOtherWalls`; on a scene with one level, a wall set to that level applies to every level.
- Under **Always deny** for Map deletes the commit creates the new walls and regions and keeps the old ones; change the
  setting and commit again.

## Limits

- Built for gridless maps. Square and hex grids are not supported yet.
- One level per call. The level's background must use the default placement: no offset, scale or rotation, and fit set
  to fill. Tiles and foreground images are not read.
- The draft lives in the GM's browser until the page is reloaded. Commit it to keep it.
- Auto walls is best on plain, high-contrast maps. Dark, busy or textured maps give a weak result. It finds long
  straight walls and the gaps in them; it does not detect doors or windows, so every opening is left as a gap.
- Lights are not marked up.

## Development

Node ^20.19.0, ^22.12.0 or 24 and later (the dev tools' floor).

```
npm install
npm test               unit tests (vitest); needs a build (npm run build) first
npm run eslint
npm run build          writes dist/index.js and dist/index.js.map
npm run check:release  fails when dist/ holds any other file
npm run test:e2e       Playwright against a live Foundry
```

The e2e run builds Wiretap and this module (production builds), starts Wiretap's sidecar and works in a live Foundry
world. It needs Wiretap checked out at `../wiretap` or at the folder in `WIRETAP_ROOT`. Run one e2e run at a time:
Foundry on port 30000 and the sidecar ports 31416 to 31419 are shared with Wiretap's own e2e. The scenes it creates are
named with the prefix `Wiretap Markup E2E ` and are removed at the end of each test.

## Licence

MIT, see `LICENSE`. Parts of the detector adapt MIT code from foundry-auto-wall; `NOTICE.md` names the files and holds
its licence text.
