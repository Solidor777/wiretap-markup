# Open bugs

- [map_commit result] When one delete chunk holds both walls and regions and the delete stops between the wall call
  and the region call (a cancelled approval or a hook refusal), the result counts the deleted walls as kept, and the
  note says the old walls and regions are kept although some are gone (`src/commit/commit.js`, the delete loop and
  `DELETE_NOTE`).
- [Wording] The `map_commit` description says "stair regions"; ladders become regions too.
- [Stale comment] `tests/e2e/walls.js` (the `viewedScene` JSDoc) says Foundry deletes placeables only on a drawn
  canvas; on Foundry 14.370 `multilevel.spec.js` deletes walls and regions on a scene that is not drawn.
