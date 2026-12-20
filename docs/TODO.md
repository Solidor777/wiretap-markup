# TODO

Deferred work only. Bugs are in `OPEN_BUGS.md`. The code holds no `TODO:` marker.

## Owner decisions

- Square and hex grids: the module is built for gridless maps. Recommendation: keep them out of 0.1.0 and keep the
  README's statement of the limit.
- Lights: `wiretap-lumen` holds lights. Recommendation: drop the item here.
- Answer keys and automatic scoring from walls the owner corrected. Recommendation: drop the item here; if it is wanted,
  build it as a separate read-only development tool.

## map_check

- A left-open opening holds open its middle cell and the cells one cell across its run, against the part of its own
  run within half the opening plus two cells. When the same run crosses those cells again within that stretch (a
  tight turn next to the opening), it does not block them either, so a sealed room can read as open by a one-cell gap.
