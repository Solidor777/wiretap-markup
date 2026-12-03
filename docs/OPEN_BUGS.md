# Open bugs

Each entry says what is wrong and who it hurts. None is fixed yet.

## map_commit and the draft model

None.

## map_view and map_draft

None.

## Detector

None.

## map_check

None.

## Tests and harness

- `recordWorldState` overwrites a pending record of another world. Hurts: a later restore of that other world.
- `connectMcp` can leave its transport open when the connect throws part-way. Hurts: the next e2e run (a held port).
- `commit.spec.js`: the Ask test can leave its pending commit dangling when an assertion throws, and `afterEach` skips
  the scene clean-up when `close()` throws. Hurts: the shared test world, which keeps prefixed scenes.
- The `draftRun` JSDoc in `commit.spec.js` says it returns an id; it returns nothing. Hurts: a reader of the test.
