# Closed bugs

## Closed in multi-level maps (2026-12-10)

- [Registry warning] `map_edit`'s listed definition logged two Wiretap registry warnings (`ops[].levels` had no
  `maxItems`; 836 bytes listed, over 800). Fixed: `levels` takes at most 50 items and the description is shorter
  (800 bytes listed). `tests/unit/definitionSize.test.js` now copies Wiretap's listed-size measurement and the
  `maxItems` rule.
- [Guide skill] `SKILL.md` was over Wiretap's 8,000-byte result cap, so `read_skill` returned a handle. Fixed by moving
  detail to `reference.md`.
- [Guide skill] `reference.md` then went over the same cap. Fixed by shortening it with no fact lost. The size test in
  `tests/unit/guideSkill.test.js` now covers every registered guide file at the size `read_skill` serves it.
- [Test] `tests/e2e/tools.spec.js` pinned the `map_edit` result without its `links` count. Fixed in the test.
- [map_commit result] After a delete that stopped partway through a chunk holding walls and regions, the note said the
  old walls and regions were all kept. Fixed: the note says a failed delete may have removed some and the counts cover
  only the finished chunks.
- [Wording] The `map_commit` description said "stair regions"; it now names stair and ladder regions.
- [Stale comment] `tests/e2e/walls.js` claimed Foundry deletes placeables only on a drawn canvas; the comment now gives
  the helper's real reasons for viewing the scene.

- [Wording] Two texts described auto walls as walls this module did not place or did place: the `OTHER_WALLS_ASK`
  text in `src/commit/commit.js` and the `map_commit` description in `src/tools/mapCommit.js`. `map_commit` treats auto
  walls as hand-made walls: it counts them toward the ask and keeps them. Fixed: the ask text, the description, the
  `levelWalls` docstring, the delete reason and the guide skill line say `map_commit` replaces the walls it wrote
  itself and keeps hand-made and auto walls. Guard: `commit.test.js` pins the ask text and the delete reason.
- [E2E setup fails on the join screen after the e2e Foundry moved to 14.370] The 14.370 join form names its user
  select `userId` (14.364: `userid`), so `login` in `tests/e2e/fixtures.js` timed out waiting for
  `select[name="userid"]`. Fixed: `login` waits for `select[name="userId"]`; it is the only copy of the selector in
  `tests/` and `scripts/`. The world `test-titan` also needed `compatibility.verified` 14.370 to auto-launch (world
  data outside this repository: the coder agent set `compatibility.verified` to 14.370 in the shared test world's
  `world.json`).
- [e2e commit.spec, hand-made walls on a one-level scene] Three `map_commit` e2e tests created a wall set to the
  scene's only level and expected it to count as "this level alone"; `levelWalls` counts such a wall as an every-level
  wall, so they got `keptOther` 0 and `deleted` 0. Not caused by 14.370. Fixed: `createTestScene` takes
  `extraLevels` (levels with no background after the first) and the three tests use a two-level scene, so a wall set
  to the first level is "this level alone". Guard: the three tests in `commit.spec.js`.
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
  not this level's and `removeOtherWalls` deleted them. The default reason also named only the scene. Fixed: walls
  set to this level alone, walls with no level and walls listing every level of the scene count toward the ask; walls
  with no level, several levels, or the only level of a one-level scene are never deleted; the default reason names
  the scene and the level. Guard:
  `commit.test.js` "splits flagged walls from hand-made ones set to this level alone", "walls with no level count
  toward the ask and several levels do not" and "walls with no level or several levels are never deleted".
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
- [Detector, closeMask ate edge ink] The erosion half of the closing counted pixels outside the image as unset, so ink
  at an image edge lost its last pixels. Fixed: `erode` takes `outsideSet`, and `closeMask` erodes with it true.
  Guard: `morphology.test.js` "closeMask keeps ink that reaches the image edges" and "closeMask still fills a gap
  that touches the image edge".
- [Detector, pruneSpurs depended on scan order] Branches were removed during the scan, so once one of two short arms on
  a junction went, the other became part of a line and stayed; the first one scanned lost. Fixed: each pass measures
  every branch on the mask as the pass started, and a junction keeps its two longest arms (long arms count as the
  longest); equal lengths at the cut all stay, because one of two mirror arms cannot be chosen symmetrically. Guard:
  `thin.test.js` "pruneSpurs keeps the longer of two short arms on one junction, whichever way the image is flipped"
  and "keeps both arms when two short arms on one junction are equally long".
- [map_check, run closing on its own middle reported loose] `findEnds` met an end only by another run or by its own
  other end. Fixed: an end is also met by its own run beyond two weld distances from that end, which covers the
  closed outline too. Guard: `checks.test.js` "a run that closes on its own middle is not loose at the closing end".
- [map_check, narrow door never opened a room] A door or window under about two cells wide left no unblocked cell
  between the two wall pieces, so the sealed pass kept the room shut and reported it sealed. Fixed: the cell at the
  middle of a left-open opening is not blocked by its own run (another run that blocks it still does). The leak half
  of the entry did not reproduce: a narrow door reports a leak at every width and offset tried (0.5 to 30 px). Guard:
  `checks.test.js` "a door narrower than two raster cells still opens a room in the sealed pass" and "... reports a
  leak when the room is open elsewhere".
- [Harness, recordWorldState overwrote another world's pending record] The record file holds one world's prior values;
  writing a second world's values over a pending one lost what the first world's restore needed. Fixed:
  `recordWorldState` throws, naming both worlds, when the record is pending for another world, and leaves it as it was.
  Guard: `e2eWorldState.test.js` "refuses to overwrite a pending record of another world and leaves it as it was".
- [Harness, connectMcp transport left open] Not reproduced. `Client.connect` of the MCP SDK closes its transport itself
  when the initialize request fails (`void this.close()` in its catch), and the transport opens no connection before
  that, so a failing connect holds no port. No code change. Guard: `e2eMcp.test.js` "closes the transport when the
  connect throws after the transport started".
- [commit.spec.js, Ask test and afterEach] A failed assertion in the Ask test left its commit waiting on the approval
  window, and a `close()` that threw in `afterEach` skipped the scene clean-up. Fixed: the Ask test denies an open
  window and settles its commit in a `finally` block; `afterEach` runs the canvas restore and the scene clean-up in a
  `finally` after `close()`, then restores the world state. Checked by the e2e run only (a live Foundry is needed).
- [commit.spec.js, draftRun JSDoc] The description said it returns the run id; it returns nothing. Fixed: the
  description says what it does.

## Closed in the markup backlog (2026-12-20)

- [map_check] A gap narrower than one raster cell that starts at a room corner read as sealed when the walls lie on
  raster cell lines (a closed run 200,200 → 600,200 → 600,600 → 200,600 → 200,200 with a `gap` from offset 5 to 15, 1000
  by 1000 rectangle, 100 px spaces: `counts.sealed` 1). The same room built from four welded runs read as sealed for
  gaps 5-15, 0-20 and 5-30 at its top-left corner. Narrow gaps whose middle lies about 13-24 px from that corner (for
  example 15-20 on the top wall, or 375-386 on a left wall run up to the corner) read as sealed on both rooms in either
  run direction: 1,152 of 185,040 swept gaps. The gap's middle cell is the corner cell; it was left open, but the other
  leg of the corner blocked its inside neighbour, so the room's first open cell touched it only by a corner; on the
  four-run room that leg is another run, which also blocked the corner cell itself. Fixed: a left-open opening also
  leaves open the cell one cell across the run on each side of its middle (and the two cells between when that cell is a
  diagonal neighbour) and the cell one cell along the run on each side (at the top-left corner both legs lie on cell
  lines and block the corner cell's two inside neighbours, so the cell along the run is the way past it), within its own
  run's band; when the band reaches past an end of its run, every other run with an end within the weld distance of that
  end leaves those cells open over its own stretch within the same overshoot of the welded end. A run that is not welded
  there, and far parts of the same run, still block those cells. A closed room can read open by a cell, the safe side.
  What the tests show: every gap 1 to 30 px wide on a 1 px step of start and width, along every wall of the 200 to 600
  room (one run and four runs, both directions, 100 px spaces), opens the room (185,040 gaps, measured once; 1,152 read
  sealed before the fix), and closed rooms with no gap still read sealed. Other room shapes and wall positions are not
  swept. Guard: `checks.test.js` "any narrow gap on a wall of the 1-run room ..." and "... 4-run room ..." (both
  directions; every gap within 50 px of a corner on a 2 px start step and a 1 px width step, coarser along the rest of
  the wall), "the closed ...-run room with no gap ... reads sealed", "a gap at the end of a four-run room top run, whose
  right run is welded by its start, opens it", "a 5-15 px gap that starts at the corner of a one-run room opens the
  room", "... of a four-run room opens the room" (gaps 5-15, 0-20 and 5-30 for each) and "a gap as wide as ... in the
  middle of a four-run room wall opens the room".
- [map_commit counts after a failed delete] `map_commit`'s deleted and kept counts covered only the delete chunks that
  finished, so walls Wiretap deleted inside a chunk that then stopped were counted as kept. Cause: the counts were
  arithmetic on the finished chunks. Fixed: `commitDraft` reads the counts from the scene after the delete loop,
  finished or failed (`countRemaining` over the ids still among the scene's walls and regions; Foundry's client removes
  each deleted document from the scene before the delete call resolves), and `DELETE_NOTE` says the counts are read
  from the scene. Guard: `commit.test.js` "counts the walls a failed delete removed before it stopped as deleted",
  "counts every wall of a second chunk that stopped after removing its wall" and "counts hand-made walls a failed
  delete removed". The live run confirmed it: a delete stopped after 2 of 3 documents and the result read 2 deleted and
  1 region kept.
- [map_check, hairpin hole] A left-open opening's middle cell was left unblocked by its whole run, so a run that turned
  back over its own door (points 200,200 400,200 250,203) left the cell open and the sealed room read as open. Fixed:
  `blockSegment` takes a `keepOpen` predicate, and an opening's cells stay open only where the segment's projected
  offset lies in the opening's band (half the opening plus two raster cells around its middle; the band wraps across
  the start of a run whose ends lie within the weld distance). Another run or a far part of the same run blocks them.
  Guard: `checks.test.js` "a far part of the same run still blocks the middle cell of its left-open opening", "a
  second run crossing the middle cell of a left-open opening still blocks it" and "a door at the seam of a loop whose
  ends nearly meet still opens the room". The live run read the hairpin room as sealed.
