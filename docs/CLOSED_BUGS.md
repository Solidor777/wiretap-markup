# Closed bugs

- [map_draft, cancel or timeout still saved a draft] Detection is synchronous, so the timer that aborts a cancelled or
  timed-out call could not fire until detection ended, and the handler then saved the draft. Fixed: after detection the
  handler yields one macrotask and calls `ctx.signal.throwIfAborted()` before it saves. Guard: `mapDraft.test.js` "does
  not save a draft when the call is aborted while detection runs".
- [map_edit, misspelled fields ignored] The item schema allows any property, so `kinds: 'fence'` was ignored and a wall
  of the default kind was added. Fixed: `applyEdits` refuses a field outside the op field list with `FIELD_INVALID:
  ops[<index>] unknown field <name>`, and nothing is applied. Guard: `model.test.js` "refuses a field the op does not
  know, naming it".
- [Guide skill, split needs an inner point] The skill did not say a drafted wall (two points) needs an `insert` before a
  `split`. Fixed: `SKILL.md` and `reference.md` say so. Guard: `guideSkill.test.js` "says a drafted wall needs an
  insert before a split".
- [map_draft, cross-origin background] `getImageData` threw a `SecurityError` that reached the agent as `OP_FAILED`.
  Fixed: `rethrowUnreadable` in `src/scene/background.js` turns it into `BACKGROUND_UNREADABLE` with a message that
  names the other origin (an existing code). Guard: `mapDraft.test.js` "refuses a background whose pixels cannot be read
  with BACKGROUND_UNREADABLE".
- [map_view, tainted canvas] `toDataURL` on a tainted canvas surfaced as `OP_FAILED`. Fixed: `mapViewHandler` passes
  the error through `rethrowUnreadable`, giving `BACKGROUND_UNREADABLE`. Guard: `mapView.test.js` "refuses a tainted
  canvas with BACKGROUND_UNREADABLE".
- [map_view, region rounding to width 0] A region such as width 0.4 passed the check before rounding and rounded to
  width 0. Fixed: `viewRegion` rounds first and refuses a rounded width or height of 0 with `REGION_INVALID`. Guard:
  `plan.test.js` "refuses a region that rounds to no width or no height".
- [map_draft, opening offsets scaled by x only] `toSceneRuns` scaled every opening offset by the x factor, which is only
  right when the working image keeps the scene's aspect; on a scene that does not, openings of vertical or sloped runs
  landed off their walls. This hurt an agent or GM on a scene whose working image does not keep the scene's aspect.
  Fixed: `toSceneOffset` converts each offset segment by segment from the working-pixel run to the scene-pixel run.
  Guard: `mapDraft.test.js` "scales a vertical run's opening by y and a horizontal run's by x".
- [map_edit listed definition over Wiretap's 800-byte guideline] Wiretap logged `script registry warning for
  "wiretap-markup__map_edit": listed definition is 1187 bytes, over the 800-byte guideline` at registration, so the
  first test of `tests/e2e/tools.spec.js` failed. Fixed: the `map_edit` description is shorter and the `ops` item schema
  types its fields loosely (no enums, bounds or `additionalProperties`), so the listed definition is 788 bytes;
  `map_view` is 617 and `map_commit` 543. `applyEdits` in `src/draft/model.js` validates each op and refuses with its
  own codes. `tests/unit/definitionSize.test.js` fails when any tool's definition passes 800 bytes.
- [Guide skill, description] `SKILL.md` description held an unquoted colon followed by a space, which YAML readers
  reject. Fixed: the description is one plain sentence with no colon.
- [Guide skill, default level] `SKILL.md` said the default level is the scene's first level. Fixed: it says the scene's
  initial level, as `src/scene/target.js` uses.
- [Guide skill, map_check loop] `SKILL.md` told the agent to run `map_check` until it is clean, which can loop on a
  deliberate open end. Fixed: it says to run it until each remaining row is a deliberate choice.
- [map_commit, deleteError drops the code] A refused delete reached the agent with only the message, so
  `APPROVAL_DENIED` and `GATE_DENIED` looked alike, and the text was not length-bounded. Cause: `commitDraft` kept
  `String(error.message)`. Fixed: `deleteError` is `<code>: <message>` (no prefix when the error has no code), the
  message cut to 160 UTF-8 bytes. Guard: `commit.test.js` "a refused delete reaches the agent with its code and a
  bounded text".
- [map_commit, COMMIT_FAILED cut by characters] The failure text was cut to 160 characters, which is up to 640 bytes, so
  Wiretap's 256-byte cut could drop the tail. Fixed: the text is cut to 160 UTF-8 bytes at a character boundary, so the
  whole message fits in 256 bytes. Guard: `commit.test.js` "a create failure text is cut by UTF-8 bytes so Wiretap keeps
  all of it".
- [map_commit, walls with no level or several levels] `levelWalls` counted every hand-made wall that applies to the
  level, including walls with no level and walls shared with other levels, so the ask threshold counted walls that are
  not this level's and `removeOtherWalls` deleted them. The default reason also named only the scene. Fixed: only
  hand-made walls set to this level alone count and are deleted; the default reason names the scene and the level.
  Guard: `commit.test.js` "splits flagged walls from hand-made ones set to this level alone" and "walls with no level or
  several levels are neither asked about nor deleted".
- [Draft model, split rounding] `split` compared openings with the unrounded cut length but reduced the moved openings'
  offsets by it before rounding, so an opening that started at the rounded cut was refused as "through" the cut and the
  halves could disagree by 0.1 px. Fixed: the cut is rounded to 0.1 px once and used for both halves. Guard:
  `model.test.js` "cuts at the rounded cut offset so an opening that starts there moves whole".
- [Draft model, re-projected openings overlap] `move` and `insert` re-projected each opening without checking the
  openings still keep apart. Fixed: after re-projecting, two overlapping openings are refused with `OPENING_OVERLAP`.
  Guard: `model.test.js` "a move or insert that makes two openings overlap is refused".
- [Op table omits OP_INVALID and POINTS_INVALID] The op table in the plan and the skill reference did not list them.
  Fixed: the plan table has a row for an unknown op name and `POINTS_INVALID` on the rows that read points; the skill
  reference lists every op refusal code; the codebase skill's table names `POINTS_INVALID` and `OPENING_OVERLAP` for
  `move` and `insert`.
