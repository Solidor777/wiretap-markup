# Open bugs

- [Wording] Two texts still describe auto walls as walls this module did not place or did place: the `OTHER_WALLS_ASK`
  text in `src/commit/commit.js` ("walls this module did not make") and the `map_commit` description in
  `src/tools/mapCommit.js` ("replacing walls this module made before"). `map_commit` treats auto walls as hand-made
  walls: it counts them toward the ask and keeps them. The texts are right for the walls `map_commit` wrote and wrong
  for auto walls.
