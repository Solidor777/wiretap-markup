# Open bugs

Each entry says what is wrong and who it hurts. None is fixed yet.

## map_commit and the draft model

- `deleteError` drops the error code. A refused delete reaches the agent with only the message, so it cannot tell
  `APPROVAL_DENIED` (the user said no) from `GATE_DENIED` (Always deny is set). The message is also not length-bounded
  the way the create failure is. Hurts: an agent that must decide whether to ask again or stop.
- `COMMIT_FAILED` cuts the failure text by characters, not UTF-8 bytes. Wiretap cuts a handler error to 256 bytes, so a
  message with multi-byte characters can lose its tail. Hurts: an agent reading a failure reason.
- Walls with no level, or with several levels, count as hand-made walls of the chosen level. The "other walls" ask
  threshold then counts walls that are not on that level, and with `removeOtherWalls` `src/commit/commit.js` also
  deletes the walls with no level set, which apply to every level of the scene; the default reason text names only the
  scene, not the level. Hurts: the GM, who is asked about walls that are not there, and loses walls of other levels.
- Splitting a run: the rounding of the cut point and the cut offset can differ, so the two halves can disagree by a
  rounding step about where the cut is. Hurts: an agent that lines up an opening with the cut.
- Re-projecting openings after `move` or `insert` does not check that two openings still do not overlap. Hurts: an
  agent that moves a wall and then commits overlapping doors.
- The op table in the plan and the skill reference omits the unknown-op refusals `OP_INVALID` and `POINTS_INVALID`.
  Hurts: an agent or maintainer reading the table to learn the refusal codes.

## map_view and map_draft

- Cancelling or timing out `map_draft` does not stop detection. Detection is synchronous, so the abort checks between
  stages only see an abort during the image load, and the handler still saves the new draft after the agent was told
  the call failed. Hurts: an agent that retries and finds a draft it did not expect.
- Misspelled `map_edit` fields are ignored without an error, because the item schema allows any property: `{ op: 'add',
  points: [...], kinds: 'fence' }` adds a wall of the default kind. Hurts: an agent that mistypes a field and gets a
  wrong draft with no error.
- The guide skill does not say a drafted wall needs an `insert` before a `split`: every drafted wall has two points,
  `split` needs an inner point, and the agent gets `INDEX_INVALID: at must be an integer from 1 to 0`. Hurts: an agent
  that follows the guide to split a drafted wall.
- A background served from another origin makes `getImageData` in `map_draft` throw a security error, which reaches
  the agent as `OP_FAILED` with no `MarkupError` code. Hurts: an agent that cannot tell why the draft failed.
- A region that rounds to width 0 is not refused. Hurts: an agent that asks for a very thin region.
- `toDataURL` on a tainted canvas surfaces as `OP_FAILED` instead of a `MarkupError` code. Hurts: an agent that cannot
  tell why the view failed.

## Detector

- `closeMask` erodes ink at the image edges, so a wall drawn to the edge of the image loses its last pixels. Hurts: the
  draft of any map with walls at the border.
- `pruneSpurs`: with two short arms on one junction, which arm survives depends on scan order, so the draft of the same
  image can change with an image flip. Hurts: draft stability.

## map_check

- `findEnds` counts a run's own other end as meeting it (closed outlines only); a run that closes on its own middle is
  still reported loose. Hurts: an agent that is told to fix a closed outline.
- A door or window narrower than about two raster cells (a quarter space each) never opens a room in the sealed pass and
  never reports a leak. Hurts: an agent that trusts a "sealed" result on a map with narrow doors.

## Tests and harness

- `recordWorldState` overwrites a pending record of another world. Hurts: a later restore of that other world.
- `connectMcp` can leave its transport open when the connect throws part-way. Hurts: the next e2e run (a held port).
- `commit.spec.js`: the Ask test can leave its pending commit dangling when an assertion throws, and `afterEach` skips
  the scene clean-up when `close()` throws. Hurts: the shared test world, which keeps prefixed scenes.
- The `draftRun` JSDoc in `commit.spec.js` says it returns an id; it returns nothing. Hurts: a reader of the test.
