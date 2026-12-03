# Wiretap Markup: agent instructions

This add-on follows the project rules of `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap/.claude/CLAUDE.md`
(style, typing, comments, documentation, headless browsers, one shared Foundry for e2e). Where this file and that one
differ, this file wins for this module.

## Commands
- `npm test`: unit tests (vitest).
- `npm run eslint`: lint.
- `npm run build`: writes `dist/index.js` and `dist/index.js.map`.
- `npm run check:release`: fails when `dist/` holds any other file.
- `npx playwright test` (`npm run test:e2e`): e2e against a live Foundry, headless. Run one e2e run at a time on this
  machine: Foundry on port 30000 and the sidecar ports 31416 to 31419 are shared with Wiretap's and titan's e2e.

Skills: invoke `wiretap:wiretap-markup` before editing this module's files.
