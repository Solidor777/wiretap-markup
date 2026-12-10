# Open bugs

- [Registry warning] `map_edit`'s listed definition makes Wiretap log two registry warnings: the `ops[].levels`
  array declares no `maxItems`, and the listed definition is 836 bytes, over the 800-byte guideline.
  `tests/unit/definitionSize.test.js` passes because its estimate is smaller than what Wiretap lists. Found by the
  e2e `tools.spec.js` "registers the markup tools" test.
- [Guide skill] `skills/wiretap-markup/SKILL.md` is 8,237 bytes, over Wiretap's 8,000-byte default result cap, so
  `read_skill` returns a handle instead of the text. Found by the e2e `tools.spec.js` read_skill test.
- [Test] `tests/e2e/tools.spec.js` "map_edit adds a run" pins the `map_edit` result without the `links` count the
  draft now returns.
- [Guide skill] `skills/wiretap-markup/reference.md` is 8,741 bytes, over Wiretap's 8,000-byte default result cap, so
  `read_skill` returns a handle for it. The unit size check covers only `SKILL.md` and measures it below its on-disk
  size (7,755 counted, 7,870 on disk). Found by the second full e2e run.
