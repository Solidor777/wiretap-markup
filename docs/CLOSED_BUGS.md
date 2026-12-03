# Closed bugs

- [map_edit listed definition over Wiretap's 800-byte guideline] Wiretap logged
  `script registry warning for "wiretap-markup__map_edit": listed definition is 1187 bytes, over the 800-byte guideline`
  at registration, so the first test of `tests/e2e/tools.spec.js` failed. Fixed: the `map_edit` description is shorter and
  the `ops` item schema types its fields loosely (no enums, bounds or `additionalProperties`), so the listed definition is
  788 bytes; `map_view` is 617 and `map_commit` 543. `applyEdits` in `src/draft/model.js` validates each op and refuses with
  its own codes. `tests/unit/definitionSize.test.js` fails when any tool's definition passes 800 bytes.
