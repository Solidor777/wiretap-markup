# Closed bugs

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
