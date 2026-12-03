# wiretap-markup: agent map markup for Foundry VTT — design

Date: 2026-12-02. Status: design for owner approval. Milestone: the second of two. The first (Wiretap core: write
permissions with GM approval, and images from add-on tools) is designed in the Wiretap repository at
`docs/superpowers/specs/2026-12-02-write-permissions-and-addon-images-design.md` and must ship first.

## Intent and why

The owner is building an MCP toolset that teaches an agent to recognise maps in Foundry VTT. This module lets an agent
mark up a scene's map with **walls, doors and windows**, using a cheap code-made **first draft** to save the agent's
context, which the agent then cleans up. It is a separate add-on module that depends on Wiretap, and it is the first
real add-on: it proves out Wiretap's add-on framework (plugin tools, add-on skills, images from add-on tools).

## Goals

- An agent can see a map in useful views, draft walls cheaply, fix the draft by small edits, check it, and commit it to
  the scene as Foundry walls.
- A guide skill teaches the agent what counts as a wall, door or window, and the order of work.
- The draft is measured: does it save context and keep accuracy, compared with the agent tracing without it.

## Non-goals

- **Lights.** Later, in a separate module (owner ruling).
- **Grids.** The first version is built for **gridless** maps (owner ruling); square and hex grid support are built on
  top later.
- One floor per run (Foundry v14 scene levels: the tools work on one chosen level).
- No import or export of other wall formats (Universal VTT and the like).
- No system-specific behaviour: walls, doors and scenes are core Foundry (Wiretap stays system agnostic).

## Anti-goals

- A draft that costs the agent more context to fix than tracing from scratch, kept anyway.
- Hand-made walls lost without the GM agreeing.
- Furniture, rugs, trees, water or the map border drawn as walls.
- A secret door guessed from the picture.

## Constraints

- Runs in the GM's browser (owner ruling): the scene image and canvas are there; **no new dependency**. The draft is
  plain JavaScript on canvas pixels (FAW, MIT, shows this works inside a Foundry module).
- Uses only Wiretap's public add-on surface: `wiretap.registerTools` / `registerTool` (handlers get `ctx.core`
  write calls, which pass Wiretap's write guard and the new permission settings), `registerSkill`, and images in tool
  results (added by the first milestone).
- Wiretap reserves `flags.wiretap`; this module marks its walls under its own flag scope.
- Image results: best practice one image per result, longest side 1,280 px; the Socket.IO bound (1,000,000 bytes)
  caps an image from the client a little below the enforcer's 1,000,000 base64 characters.
- Clean room: GMAP (AGPL) and HUJI (no licence) reach this module only as ideas in our own words (the harvest's
  clean-room documents were checked and 42 passages rewritten). MIT sources (FAW, AUTOWALL) may be adapted with their
  notice kept and cited.
- Tooling and style copy Wiretap's: same build, test and lint setup and code style, so this module is the template
  for later add-ons (my call).
- The test maps are the owner's bought maps (no licence file found; inferred personal-use licence). They and anything
  derived from them never enter this public repository.

## Approaches considered

- Where it runs: GM browser (chosen) over the sidecar (needs an image library, a new dependency).
- Core or add-on: add-on (owner ruling, to prove the framework) over Wiretap core.
- Draft: a small draft that does only the easy part, reports its confidence and is measured (chosen), over no draft
  or a full draft that also labels doors and windows (weak per the harvest: the best classical detector measured found
  50-80 % of walls with 25-45 % precision, on its author's 3 maps).
- Milestone shape: core first, then this module (chosen), over one combined milestone or a temporary delete switch.

## Design decided with the owner

### Tools (proposal from the harvest, accepted in shape)

Positions are in the scene's pixels (gridless).

1. **map_view** — returns one PNG view of the scene: whole map, a quarter, or a pixel region. It draws its own light
   reference lattice with pixel labels in the margins (a view-only aid; the harvest found printed coordinates help
   models trace; it is not a Foundry grid and is never saved). It can overlay the current draft or the scene's walls,
   numbered by id, coloured by kind.
2. **map_draft** — runs the draft detector on the scene background and keeps the result as the working draft. Writes
   nothing to the scene. Returns a short summary: counts of wall runs and openings and how sure it is, not every point.
   The draft does long straight walls and the gaps in them as unlabelled openings; the agent decides door, window,
   archway or plain gap.
3. **map_edit** — small fixes to the draft by id: delete, move a point, split, join, add a run, set an opening's kind
   (door, window, secret door, plain gap). The agent never re-sends the whole answer.
4. **map_check** — finds likely mistakes by id: loose wall ends, doors not set in a wall, rooms sealed with every door
   open, rooms that leak with every door shut.
5. **map_commit** — writes the draft to the scene as wall documents in chunks through `ctx.core`. Walls it writes
   carry this module's marker flag.

The draft is stored as **wall runs** (a straight or bent wall with an id, points, and openings along it), turned into
Foundry wall segments only on commit.

Wiretap holds each tool's listed definition to an 800-byte guideline, so the listings name no `map_edit` op, opening
kind, run kind or window style. The guide skill carries them: the ops and their fields, the run and opening kinds, the
window styles and the `map_check` row kinds.

### Windows (owner ruling)

- Two kinds: **clear** (blocks movement; sight and light pass) and **close-up** (blocks movement; sight and light pass
  only within a distance, Foundry's proximity sense type).
- A world setting, **Default window style**: clear, close-up, or **mixed** (the agent decides per window). Proposed
  default: mixed. What the user tells the agent directly always wins; the skill tells the agent to check the setting
  when the user has not said.
- Mixed-mode rule of thumb in the skill: for an outdoor scene with a building in it (a farm with a house), block sight
  looking **in** beyond 1-2 spaces depending on the window's size, and leave it clear looking **out**.
- Foundry fact (read in v14 source): a wall's direction is one field for sight, light and movement together, and token
  movement collision honours one-sided walls (`client/canvas/placeables/token.mjs:2806`,
  `client/canvas/geometry/clockwise-sweep.mjs:86,272-276`, `client/config.mjs:775`). So a one-way window is **two
  walls on one line**: a movement-only wall blocking both ways, and a one-sided sight-and-light wall with the
  proximity threshold. The tools build the pair; the agent handles one window.
- Distances use the scene's distance unit (Foundry keeps one on gridless scenes).

### Existing walls (owner ruling)

- By default, commit **replaces only walls this module made before** (by its marker) and leaves hand-made walls.
- The agent removes other walls only on the user's instruction.
- If the scene already has many walls this module did not make, the agent **asks the user** before committing.
  Proposed threshold: more than 20 (my call).
- Replacing its own walls is a deletion and goes through Wiretap's Maps-deletes permission (ask by default). Under
  Always deny, the commit stops and tells the agent to ask the user to change the setting.
- Backups: the skill tells the agent to back up the scene's walls with Wiretap's `backup_documents` before commit.

### The guide skill (registered with `registerSkill`)

Teaches, in our own words: what is a wall (blocks sight and movement) and what is not (furniture, rugs, trees, water,
floor patterns, the map border); low fences and curtains block only one of movement or sight; a door or window is an
opening set in a wall; a gap with no door is floor; secret doors are never guessed. Order of work: whole view, draft,
overlay, quarters, zoom on every opening, check, back up, commit. Always zoom before deciding an opening (the harvest:
the weaker model failed at doors because it never zoomed). The window rules and the existing-wall rules above.

### Measuring the draft (owner ruling)

- Judged **by eye** for this milestone: the agent marks up the owner's test maps with and without the draft; the owner
  compares the results, and the context used is recorded.
- Test maps (gridless, each with lighting variants sharing one layout), from the owner's local collection:
  church catacombs (clean dungeon), abandoned mine "deep" (dark cave), death house 1 (furnished house with windows),
  orphanage (building in a yard, many windows), harbor warehouse (crowded interior, docks, water), stables (outdoor:
  fences, roofed barn, gate). Two variants each (a plain one and a dark or busy one).
- Answer keys and automatic scoring come later, once the tools exist: the agent drafts, the owner corrects, the
  corrected walls become keys. (The MIT project's labels were checked and are unusable: partial pixel masks, images not
  included.)
- If the draft does not earn its keep, it is removed; the other tools stand on their own.

### Order of work inside the milestone (proposal)

1. Module scaffold, `map_view`, `map_commit`, the skill: enough for a strong model to trace a map with no draft. This
   is the baseline.
2. `map_draft`, `map_edit`, `map_check`.
3. The by-eye comparison on the test maps.


## Builder-check answers (designer's calls, under the owner's delegated authority)

1. **Core first.** This module's plan is written only after the core milestone has merged. It builds against the real
   image result shape and the real permission behaviour, with no stubs.
2. **Scene, level and coordinates.**
   - Every tool takes an optional scene id, defaulting to the scene the GM is viewing, and an optional level id,
     defaulting to the scene's initial level.
   - Positions are Foundry scene coordinates, the canvas frame including the scene padding offset. They are the
     numbers that wall documents store, and the view's lattice labels use them.
   - The draft reads only the chosen level's background image. Tiles and foreground or overhead images are not used.
3. **Run kinds.** Each wall run has a kind:
   - **wall**: blocks movement, sight, light and sound.
   - **fence**: blocks movement only, for low fences and railings.
   - **curtain**: blocks sight and light only.
   `map_edit` can set a run's kind, `map_view` colours by it, and commit maps each kind to Foundry's sense types.
4. **Window sides and distance.**
   - A window opening records its inside side, from a point the agent gives or from the room that the check step
     finds.
   - "One space" is the scene's grid size in pixels. Foundry keeps a grid size and distance on gridless scenes too.
   - In mixed mode the default is 1 space for a small window and 2 for a large one. The agent may give any distance.
5. **Many existing walls.** `map_commit` enforces the rule. If the scene has more than 20 walls this module did not
   make, commit refuses unless the call says the user was asked. The skill explains this.
6. **Commit order.**
   1. Create the new walls first.
   2. Delete the module's old walls.
   - If the delete is denied or fails, the result says so, and the scene keeps both sets until the agent retries.
     Missing walls are worse than duplicates.
   - Each chunk reports how far it got.

## Left to the builder

- The draft algorithm (classical, plain JS on canvas pixels; MIT sources may be adapted; the harvest's evidence file
  lists thresholds, failure cases and segment volumes).
- Where the working draft lives between calls (client memory per scene and level is the obvious place).
- Tool argument shapes and result sizes within Wiretap's budgets.
- The view's resolution per mode within the 1,280 px best practice and the Socket.IO bound.
- The module manifest, release packaging, and README.

Evidence: `C:/Users/emper/.claude/corpora/map-markup/design-evidence.md` (outside this repository).
