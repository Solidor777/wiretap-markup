# Wiretap Markup: one-click auto walls (design)

Status: approved 2026-12-04 by the dispatcher under the owner's delegated authority.

## Intent

The owner judged the M1 comparison and ruled (owner's words, `user-words.md`, 2026-12-03 evening and 2026-12-04):

- "Make the draft tool an automated function that can be run from a button or macros or agents, but agents doing mark
  up on their own should not start from it."
- The click ends in a "Confirmation dialog". The use: "when you want to do it by hand, but want something to start
  with."

So auto walls is a starting point for a GM who will finish the walls by hand in Foundry. It is not the agent's markup
workflow: an agent marking up a map traces it with `map_view`, `map_edit`, `map_check` and `map_commit`.

## Goals

- One function, `autoWalls`, that finds walls in the scene's background (the existing detector), shows the GM a
  confirmation dialog, and on confirm places the walls in the scene.
- Three ways to run it: a button on Foundry's Walls controls (GM only), a macro through the module API, and an agent
  tool when the user asks for it.
- The guide skill tells agents to trace by hand and to call the auto-walls tool only when the user asks for it.

## Non-goals and anti-goals

- No preview layer or edit window: the GM edits the placed walls with Foundry's own wall tools.
- Grids, lights and answer keys stay deferred.
- Anti-goal: auto walls touching walls it did not place. Hand-made walls and walls an agent committed with
  `map_commit` are never changed or deleted by auto walls.
- Anti-goal: walls placed without the GM seeing the dialog, except a macro that opts out (below).

## Approaches considered

1. Walls straight into the scene with no dialog. Rejected: the owner asked for a confirmation dialog.
2. A preview layer to accept or cancel. Rejected: a new canvas layer and window; the owner chose a dialog.
3. **Chosen:** detect first, then a dialog that states what will happen, then place the walls on confirm.

## Design

- **Function.** `autoWalls({ sceneId?, levelId?, region?, confirm = true })` runs in the GM's browser. It resolves the
  scene and level the same way the other tools do (the viewed scene and its initial level by default), runs the
  detector, and builds walls with the same wall-field table `map_commit` uses (kinds, doors, windows by the Default
  window style setting).
- **Openings.** An opening the detector could not classify is left as a gap; the GM adds a door or window by hand.
- **Marking.** Placed walls carry `flags['wiretap-markup'].source = 'auto'`. Running auto walls again on the same level
  replaces only walls with that flag. `map_commit` treats auto walls as hand-made walls (they belong to the GM once
  placed).
- **Dialog.** Title "Auto walls". Body: the scene and level; how many walls, doors and windows will be placed; how many
  earlier auto walls will be replaced; that other walls stay as they are; that auto walls are a rough start to finish
  by hand. Buttons: Place walls / Cancel. The window sizes to its content.
- **Button.** A GM-only tool button in the Walls scene controls, "Auto walls", runs `autoWalls()` on the viewed scene.
  While detection runs, a notification says it is working.
- **Macro.** `game.modules.get('wiretap-markup').api.autoWalls(options)` returns
  `{ placed, replaced, doors, windows, gaps }` or `null` when cancelled. `confirm: false` skips the dialog for a
  GM's own macro.
- **Agent tool.** `map_draft` is replaced by `map_auto_walls` (no aliases: Wiretap is unpublished). It always shows the
  dialog to the GM (so the GM confirms what an agent asked for) and returns the same summary, or a cancelled result.
  Its definition says to call it only when the user asks for auto walls. The in-memory draft that `map_draft` made is
  removed; `map_view`, `map_edit`, `map_check` and `map_commit` work on agent-made drafts only.
- **Writes.** The button and macro write as the GM through Foundry directly. The agent tool writes through Wiretap's
  `ctx.core`, so creates are free and replacing earlier auto walls follows the Map deletes setting.
- **Guide skill.** Tracing by hand is the workflow. Auto walls is mentioned only as something the user may ask for.

## Left to the builder

The control button's icon, the dialog layout, the localization keys, and how detection progress is shown.
