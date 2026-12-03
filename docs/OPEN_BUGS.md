# Open bugs

Each entry says what is wrong and who it hurts. None is fixed yet.

## map_commit and the draft model

None.

## map_view and map_draft

None.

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
