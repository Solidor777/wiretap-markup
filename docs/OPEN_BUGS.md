# Open bugs

Each entry says what is wrong and who it hurts. None is fixed yet.

## map_commit and the draft model

None.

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
