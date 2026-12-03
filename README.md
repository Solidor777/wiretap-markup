# Wiretap Markup

A Foundry VTT v14 add-on for [Wiretap](https://github.com/Solidor777/wiretap). It gives an AI agent five tools to mark
up a scene map with walls, doors and windows. A code-made first draft finds the long straight walls and the gaps in
them, so the agent spends its context on checking and fixing instead of tracing the whole map.

Every tool runs in the GM's browser through Wiretap's plugin API. Nothing runs on a server of its own.

## Requirements

- Foundry VTT v14.
- The Wiretap module, enabled in the world.
- A GM user signed in to the world: the tools run in the GM's browser and are not offered without one.
- `wiretap-markup` listed in Wiretap's **Risk gate: plugin modules** setting (id `allowedPluginModules`). Until it is
  listed, Wiretap hides this module's tools and its guide skill from agents.

## Install

1. In Foundry, open **Add-on Modules**, choose **Install Module** and paste the manifest URL:
   `https://github.com/Solidor777/wiretap-markup/releases/latest/download/module.json`.
   Or copy this folder into `Data/modules/wiretap-markup`.
2. Enable **Wiretap** and **Wiretap Markup** in the world.
3. Add `wiretap-markup` to Wiretap's **Risk gate: plugin modules** setting (id `allowedPluginModules`).

## The tools

Wiretap lists each tool as `wiretap-markup__<name>` (Claude Code shows `mcp__wiretap__wiretap-markup__<name>`). Every
tool takes optional `scene` (a scene id; default the viewed scene) and `level` (a level id; default the scene's
initial level). One level is worked per call, and the draft reads only that level's background image.

- `map_view`: arguments `area` (`whole`, `nw`, `ne`, `sw` or `se`) or `region` (`[x, y, width, height]` in scene
  pixels), not both; `overlay` (`draft` by default, `walls` or `none`). Result: One PNG of the map with a labelled
  lattice, and `{ scene, level, region, scale, step, overlay, shown }`.
- `map_draft`: arguments `timeoutMs` (1,000 to 60,000). Result: The working draft is replaced; `{ runs, openings, high,
  low, sure, work }`. Writes nothing to the scene.
- `map_edit`: arguments `ops`: 1 to 100 edit operations, applied in order, all or none (the guide skill lists them).
  Result: `{ applied, created, runs, openings }`.
- `map_check`: arguments `scene` and `level` (both optional). Result: `{ issues, counts, insideSet, more, windowStyle
  }`: likely mistakes by id. Sets the inside side of windows it can place.
- `map_commit`: arguments `userAsked`, `removeOtherWalls`, `reason` (1 to 500 characters). Result: `{ created, deleted,
  keptModule, keptOther, progress }`, plus `deleteError` (starting with Wiretap's code, such as `APPROVAL_DENIED` or
  `GATE_DENIED`) and `note` when the old walls could not be deleted.

Every refusal is an error whose text starts with a code, such as `NO_BACKGROUND: The level has no background image.`.
Positions are Foundry scene pixels: the canvas including its padding, the numbers wall documents store.

## The guide skill

The module registers the skill `wiretap-markup__markup`. An agent reads it with Wiretap's `read_skill` tool, and a
`claude` started from Wiretap's terminal finds it in the skill folder. It covers what counts as a wall, door or
window, the order of work, the `map_edit` operations, the window rules and the existing-wall rules.

## Settings

**Default window style** (world setting, GM only): `Clear`, `Close-up` or `Mixed` (the default).

- Clear: movement is blocked; sight and light pass.
- Close-up: movement is blocked; sight and light pass only within a distance.
- Mixed: the agent decides each window. For a building inside an outdoor scene it blocks sight looking in and leaves it
  clear looking out.

What you tell the agent always wins over the setting.

## Permissions

The module writes only through Wiretap's tools, so Wiretap's permission settings apply:

- Creating walls never asks: Wiretap's write permissions never ask for a create (other gates such as
  `allowUserWrites`, `allowFileUpload` and `allowMacroExecution` can still refuse), and **Map changes** covers
  updates and replaces only, so neither setting stops `map_commit` from creating walls. Deleting the old walls
  falls under **Map deletes** (Ask by default). `map_commit` passes a `reason` that the approval window shows.
- Every wall the module writes carries `flags['wiretap-markup'] = { run: <run id> }`, plus `opening: <opening id>` on
  door and window walls. A later commit replaces only walls with that flag and keeps hand-made walls, unless the user
  asked to remove them.
- With more than 20 hand-made walls on the level, the commit refuses until the user has been asked. Walls set to that
  one level and walls that apply to every level (no level set, or every level of the scene set) count; walls set to
  only some of the levels do not. Walls that apply to every level and walls set to several levels are never deleted
  by `removeOtherWalls`; on a scene with one level, a wall set to that level applies to every level.
- Under **Always deny** for Map deletes the commit creates the new walls and keeps the old ones; change the setting and
  commit again.

## Limits

- Built for gridless maps. Square and hex grids are not supported yet.
- One level per call. The level's background must use the default placement: no offset, scale or rotation, and fit set
  to fill. Tiles and foreground images are not read.
- The draft lives in the GM's browser until the page is reloaded. Commit it to keep it.
- The draft is best on plain, high-contrast maps. Dark, busy or textured maps give a weak draft, and tracing by hand
  can cost less than fixing it.
- Lights are not marked up.

## Development

```
npm install
npm test               unit tests (vitest)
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
