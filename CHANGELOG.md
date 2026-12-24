# Changelog

## 1.0.0

The first public release. It needs Foundry VTT 14.370 or later and Wiretap 1.0.0 or later.

- Five tools that let an agent mark up a scene map through Wiretap: `map_view` shows a level with a labelled lattice and
  the draft or the walls drawn over it, `map_edit` edits the draft, `map_check` lists likely mistakes, `map_commit`
  writes the draft to the scene, and `map_auto_walls` runs auto walls when the user asks for it.
- Walls, fences, curtains, doors, secret doors and windows; walls that stand on several levels; and stairs and ladders
  between levels, written as regions.
- Auto walls: a button in the Walls controls, a macro and the agent tool find the long straight walls in the level
  background and place them, after a confirmation dialog, for the GM to finish.
- A guide skill, `wiretap-markup__markup`, that tells the agent how to work.
- Two world settings: Default window style and Merge tolerance.
- Built for gridless maps: square and hex grids are not supported yet.
