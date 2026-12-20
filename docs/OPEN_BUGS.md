# Open bugs

- [map_check] A gap narrower than one raster cell that starts at a room corner reads as sealed when the walls lie on
  raster cell lines. Measured: a closed run 200,200 → 600,200 → 600,600 → 200,600 → 200,200 with a `gap` from offset
  5 to 15, on a 1000 by 1000 rectangle with 100 px spaces (25 px cells), gives `counts.sealed` 1, on the current
  code and on the code before the opening band. The gap's middle cell is the corner cell, which both walls cross;
  it is left open, but its only open 4-neighbours lie outside the room, and the room's first inside cell touches it
  only by a corner. The same gap 200 px along the edge reads open.
