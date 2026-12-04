# wiretap-markup M1: agent map markup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development with dispatching-sdd-agents
> to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `wiretap-markup`, a Foundry VTT v14 add-on module for Wiretap that gives an agent five tools
(`map_view`, `map_draft`, `map_edit`, `map_check`, `map_commit`) and a guide skill to mark up a gridless scene's map
with walls, doors and windows, then compare tracing with and without the code-made draft on the owner's six test maps.

**Architecture:** A plain browser ES module, built by Vite into `dist/index.js`, registers its tools and skill on
Wiretap's `wiretap.registerTools` hook and imports nothing from Wiretap. Tool handlers run in the GM's browser: the
working draft lives in memory per scene and level as wall runs (straight or bent walls with openings), the draft
detector is pure functions over an RGBA pixel buffer, and `map_commit` expands runs into Wall documents through
`ctx.core` (Wiretap's write guard and write permissions), marked with this module's own flag scope.

**Tech Stack:** JavaScript ES2022, Vite 8 (library build, terser), vitest 4 (node environment), Playwright 1.60
(headless e2e against Foundry v14 on :30000, Wiretap's e2e gate sidecar, the MCP SDK client), eslint 9 with
eslint-plugin-jsdoc. No runtime dependency.

**Spec:**
`C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup/docs/specs/2026-12-02-wiretap-markup-m1-design.md`
(its "Builder-check answers" section settles the open questions). Owner's words:
`C:/Users/emper/.claude/work/map-markup/user-words.md` (section "Walkthrough, 2026-12-02"). Evidence:
`C:/Users/emper/.claude/corpora/map-markup/design-evidence.md` and
`C:/Users/emper/.claude/corpora/map-markup/foundry-v14-wall-facts.md`.

**Roots used below:**
- `R` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup` (this repository; branch `m1-map-markup`).
- `W` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap` (Wiretap; read only, never edited by this plan).
- `FV` = `C:/FoundryVTT/V14/foundry` (Foundry v14 source; read only).
- `CMP` = `C:/Users/emper/.claude/work/map-markup/comparison` (comparison run output, outside every repository).

Every path in a task is relative to `R` unless it starts with `W/`, `FV/`, `CMP/` or a drive letter.

Execution method: one at a time (superpowers:subagent-driven-development with dispatching-sdd-agents)

## Global Constraints

Include this whole section in every task's dispatch; every task's requirements include it.

- The user asked for an add-on module that lets an agent mark up Foundry maps with walls, doors and windows, with a
  code-made first draft that saves the agent's context, measured by eye against tracing without it. Work outside that
  ask is out of scope: report it, do not build it.
- Platform: Foundry VTT v14 only. Module id `wiretap-markup`; it requires the module `wiretap`. Plain JavaScript (no
  Svelte, no styles in this milestone).
- No runtime dependency. New devDependencies use Wiretap's versions exactly: `@modelcontextprotocol/sdk ^1.29.0`,
  `@playwright/test ^1.60.0`, `eslint ^9.3.0`, `eslint-plugin-jsdoc ^48.2.5`, `terser ^5.48.0`, `vite ^8.0.14`,
  `vitest ^4.1.7`. Any other dependency is an architectural choice that needs the owner's consent: stop and report.
- Only Wiretap's public add-on surface: the hook `wiretap.registerTools` with `api.apiVersion === 1`,
  `api.registerTool`, `api.registerSkill`, and in handlers `ctx.core`, `ctx.shape.images`, `ctx.dom`, `ctx.signal`.
  Source under `src/` imports nothing from Wiretap (Wiretap is a separate module; the e2e tests may run Wiretap's
  files).
- Wiretap reserves `flags.wiretap`. Walls this module writes carry `flags['wiretap-markup'] = { run: <run id> }` (plus
  `opening: <opening id>` on door and window walls); that flag scope is the module's marker.
- Image results: one PNG per result, longest side at most 1,280 px, base64 text at most 880,000 characters (this
  module's margin under Wiretap's 900,000-byte serialized result bound, which sits below the 1,000,000-byte Socket.IO
  message bound).
- A handler error that is not Wiretap's own `ScriptError` reaches the agent as `OP_FAILED` with its message cut to 256
  UTF-8 bytes, so every refusal of this module is a `MarkupError` whose message starts with its code
  (`"NO_BACKGROUND: ..."`) and stays short.
- Positions are Foundry scene coordinates: the canvas frame including the padding offset, the numbers wall documents
  store in `c`. One "space" is the scene's grid size in pixels (`scene.dimensions.size`), kept on gridless scenes too.
  Distances in wall thresholds use the scene's grid distance unit.
- One level per call: every tool takes optional `scene` (default `game.scenes.viewed`) and `level` (default
  `scene.initialLevel`). The draft reads only the chosen level's background image (no tiles, no foreground).
- Clean room: never open anything under `C:/Users/emper/.claude/corpora/map-markup/src/GMAP` or `.../src/HUJI`; use only
  the evidence file's restatements of their ideas. MIT sources `.../src/FAW` and `.../src/AUTOWALL` may be read and
  adapted; adapted code cites its source file and points to `NOTICE.md`. Algorithms cite their paper (named per task).
  Source files never mention proprietary software.
- The owner's test maps (under `E:/Tabletop/Generic Assets/Maps/Map Doctor (03_03_2024)`) and anything derived from them
  (views, transcripts, results) never enter this repository, not even gitignored folders. Test images are synthetic,
  built by code in the tests.
- Code style (Wiretap's): 120-character lines; multi-line `{}` for every conditional scope; objects with more than one
  property and arrays with more than one entry are multi-line; every variable has a type and a one-line comment;
  every function has a JSDoc block with purpose, typed params (`{Type} [optional] - description`) and typed return.
  Comments state what the code does or why, in the present tense; no task, plan or spec references, no history; only a
  plain `TODO:` marker, logged in `docs/TODO.md`.
- Hygiene: no test code in the shipping build; no dynamic import in shipping code; build output only in `dist/`
  (`dist/index.js`, `dist/index.js.map`); nothing deletes files permanently (recycle with `trash` only; no `rm`,
  `unlink`, `rmSync`, `rimraf` in code or tests); debug artifacts go to `debug/dumps/` and are never committed; raw
  `console.log` is banned (`src/log.js` is the one console sink).
- e2e: headless only (`headless: true`). Only one e2e run at a time on this machine (Wiretap's and titan's included):
  Foundry on :30000, the sidecar ports 31416-31419, Wiretap's `dist/` and the `test-titan` world's module
  configuration are shared. Free when `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State Listen`
  returns nothing and no e2e run is active. Every wait inside a loaded page (`expect.poll`, `waitForFunction`,
  `toPass`, explicit `timeout:`) is at most 1,000 ms, except world boot, login, page reload, the build, per-test limits
  and a wait on Foundry drawing a scene's canvas (owner ruling 2026-12-03). The e2e world is shared: create only valid
  documents, name every document it creates with the prefix `Wiretap Markup E2E `, and remove them in a `finally`.
- Tests: no assertion on wall-clock duration; tests that write files use unique folders under the gitignored
  `test/tmp/`.
- Commit each task as one commit once `npm test` and `npm run eslint` pass, ending the message with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push.
- Bugs found go to `docs/OPEN_BUGS.md` (create it when the first bug is found), deferrals to `docs/TODO.md`; report
  each one in the task report at once.

## Review Focus

Inputs the spec implies that are most likely to bite a person; each line names the task whose tests pin it.

1. A scene with padding (the default 0.25) or a shifted background: every position must include `sceneX`/`sceneY`, or
   walls land a padding width away from the drawn walls. Pinned by Task 11 (`toSceneRuns` unit test with a padded rect)
   and Task 6 (e2e region equals `[sceneX, sceneY, 1000, 800]` on a padded scene).
2. A level background that is missing, or offset, scaled, rotated or not set to fill: the pixel-to-scene mapping would
   be wrong, so the tools refuse (`NO_BACKGROUND`, `BACKGROUND_TRANSFORMED`). Pinned by Task 3 (`target.test.js`).
3. A painted map whose PNG view exceeds the image bound at 1,280 px: the view shrinks until it fits and reports its
   real scale. Pinned by Task 4 (`encode.test.js`).
4. A commit whose delete of the old walls is denied, then retried: the first commit keeps both sets; the retry removes
   every earlier marked wall and keeps the set it just created. Pinned by Task 5 (`commit.test.js`).
5. Night and dark-lit variants: a large uniformly dark area must not read as wall ink. Pinned by Task 8
   (`ink.test.js`, "a uniformly dark area is not ink").

## Model/Effort directives

- Implementers: `wiretap:foundry-module-dev` for client `.js` under `src/`; `wiretap:wiretap-coder` for tests, build
  config, tooling, e2e harness, the skill text, docs and the comparison run. Per-task assignment:

| Task | Implementer |
|---|---|
| 1 Scaffold, toolchain, setting | `wiretap:wiretap-coder` |
| 2 Draft model and edits | `wiretap:foundry-module-dev` |
| 3 Scene target, registration, `map_edit` | `wiretap:foundry-module-dev` |
| 4 `map_view` | `wiretap:foundry-module-dev` |
| 5 `map_commit` | `wiretap:foundry-module-dev` |
| 6 e2e harness and tool e2e | `wiretap:wiretap-coder` |
| 7 Commit e2e | `wiretap:wiretap-coder` |
| 8 Detector: ink mask and morphology | `wiretap:foundry-module-dev` |
| 9 Detector: thinning and tracing | `wiretap:foundry-module-dev` |
| 10 Detector: wall runs and openings | `wiretap:foundry-module-dev` |
| 11 `map_draft` | `wiretap:foundry-module-dev` |
| 12 `map_check` | `wiretap:foundry-module-dev` |
| 13 Guide skill | `wiretap:wiretap-coder` |
| 14 Comparison, without the draft | `wiretap:wiretap-coder` |
| 15 Comparison, with the draft, and the side-by-side report | `wiretap:wiretap-coder` |
| 16 Docs and the codebase skill | `wiretap:wiretap-coder` |

- Reviewers after each task: `wiretap:wiretap-spec-reviewer`, then `wiretap:wiretap-code-reviewer`. Three fix rounds at
  most per task (dispatching-sdd-agents rules).
- Final review: `sdd-final-reviewer` over the whole branch, its dispatch carrying the Global Constraints above and
  Wiretap's project rules (`W/.claude/claude.md`).
- Execution method: one at a time (superpowers:subagent-driven-development with dispatching-sdd-agents)

## Buddy-check directives

- Plan buddy check: declined 2026-12-03 by the dispatcher under the owner's delegated authority.
- Pre-authorized buddy checks: none. The add-on writes only through Wiretap's `ctx.core` and adds no security boundary
  or protocol of its own.
- Standing rule: auto-upgrade to a buddy check (`wiretap:wiretap-spec-reviewer` and `wiretap:wiretap-code-reviewer`)
  when a diff changes Wiretap itself or how writes are approved; otherwise the single spec-then-code review.

## Dispatcher rulings (2026-12-03, under the owner's delegated authority)

- The design points the plan settles (one-way close-up windows when the inside side is known, what blocks a commit,
  Always deny retries, refusing moved or scaled backgrounds, `removeOtherWalls`, the `timeoutMs` argument of
  `map_draft`, window walls passing sound, `w1` overlay labels, the sealed-room and leak definitions, the task order)
  are accepted.
- Task 1 also adds `.claude/settings.json` enabling the `wiretap@personal-skills` plugin for this workspace (as
  Wiretap's does) and a short `.claude/CLAUDE.md` pointing to Wiretap's project rules, which this add-on follows.
- Task 16 also adds the `wiretap-markup` skill row to the skills table in Wiretap's `.claude/CLAUDE.md` (growth rule).
- **Tasks 14 and 15 wait for the owner.** They need new tooling (the driver script), 24 paid Opus sessions, and copies
  of the owner's bought maps in Foundry's data folder. The owner's rules require asking before new tooling. Run Tasks
  1-13 and 16, then stop and report; do not start Task 14.

## File Structure

- `module.json`, `package.json`, `vite.config.mjs`, `vitest.config.mjs`, `eslint.config.js`, `jsconfig.json`,
  `.gitignore`: Manifest and toolchain, trimmed copies of Wiretap's.
- `scripts/check-module-build.mjs`, `scripts/lib/moduleBuildCheck.mjs`: Build and release check.
- `scripts/e2e-foundry-server.mjs`, `scripts/lib/superviseServer.mjs`, `playwright.config.mjs`: e2e Foundry launcher and
  config.
- `lang/en.json`: Setting texts.
- `src/index.js`: Entry: settings on `init`, registration on `wiretap.registerTools`.
- `src/constants.js`, `src/errors.js`, `src/log.js`, `src/settings.js`: Ids, `MarkupError`, console sink, Default window
  style setting.
- `src/draft/geometry.js`, `src/draft/model.js`, `src/draft/store.js`: Polyline math, the run/opening model and its
  edits, the in-memory draft store.
- `src/scene/target.js`, `src/scene/background.js`: Scene and level resolution, background image loading.
- `src/view/plan.js`, `src/view/walls.js`, `src/view/render.js`, `src/view/encode.js`: View geometry, wall-kind reading,
  canvas drawing, PNG fitting.
- `src/commit/wallData.js`, `src/commit/commit.js`: Runs to Wall data, the commit order and wall rules.
- `src/detect/ink.js`, `src/detect/morphology.js`, `src/detect/thin.js`, `src/detect/trace.js`, `src/detect/runs.js`,
  `src/detect/detect.js`: The draft detector, pure over pixel buffers.
- `src/check/raster.js`, `src/check/checks.js`: Raster flood fill and the likely-mistake checks.
- `src/tools/args.js`, `src/tools/map*.js`, `src/tools/index.js`, `src/tools/register.js`: Tool definitions, handlers,
  the tool list, registration.
- `skills/wiretap-markup/SKILL.md`, `skills/wiretap-markup/reference.md`: The guide skill delivered through Wiretap.
- `tests/unit/*`, `tests/helpers/*`: vitest unit tests, synthetic image and PNG helpers.
- `tests/e2e/*`: Playwright harness and specs.
- `NOTICE.md`, `README.md`, `docs/PROGRESS.md`, `docs/TODO.md`: Third-party notice, user docs, tracking.

---

### Task 1: Scaffold, toolchain and the Default window style setting

The user asked for the wiretap-markup module. This task delivers its skeleton: a manifest, Wiretap's toolchain
trimmed for an add-on with no UI, styles, sidecar or node-pty, and the one world setting the owner ruled on
(Default window style).

**Read first:** `W/package.json`, `W/module.json`, `W/vite.config.mjs`, `W/vitest.config.mjs`, `W/eslint.config.js`,
`W/jsconfig.json`, `W/.gitignore`, `W/scripts/check-module-build.mjs`, `W/scripts/lib/moduleBuildCheck.mjs`, and the
release-check cases of `W/tests/unit/buildOutput.test.js`, `W/tests/unit/noPermanentDelete.test.js`,
`W/tests/unit/noWallClockBounds.test.js`. Copy and trim; do not import from `W`.

**Files:**
- Create: `package.json` (and `package-lock.json` from `npm install`), `module.json`, `vite.config.mjs`,
  `vitest.config.mjs`, `eslint.config.js`, `jsconfig.json`, `.gitignore`, `scripts/check-module-build.mjs`,
  `scripts/lib/moduleBuildCheck.mjs`, `lang/en.json`, `src/index.js`, `src/constants.js`, `src/errors.js`,
  `src/log.js`, `src/settings.js`
- Test: `tests/unit/settings.test.js`, `tests/unit/moduleBuildCheck.test.js`, `tests/unit/noPermanentDelete.test.js`,
  `tests/unit/noWallClockBounds.test.js`

**Interfaces:**
- Produces:
  - `src/constants.js`: `MODULE_ID = 'wiretap-markup'`, `FLAG_SCOPE = 'wiretap-markup'`,
    `SETTING_WINDOW_STYLE = 'windowStyle'`, `WINDOW_STYLES = ['clear', 'closeup', 'mixed']`,
    `WINDOW_STYLE_DEFAULT = 'mixed'`, `SUPPORTED_API_VERSION = 1`.
  - `src/errors.js`: `class MarkupError extends Error`, `constructor(code: string, text: string)`, sets `this.code`
    and `this.message = `${code}: ${text}``.
  - `src/log.js`: `warn(text: string): void`, writes `wiretap-markup | <text>` with `console.warn`.
  - `src/settings.js`: `registerSettings(settings = game.settings): void` and
    `readWindowStyle(settings = game.settings): 'clear' | 'closeup' | 'mixed'`.

**Values:**
- `package.json`: `name: 'wiretap-markup'`, `version: '0.1.0'`, `private: true`, `type: 'module'`, `license: 'MIT'`,
  `author: 'Solidor'`, no `dependencies`; `devDependencies` exactly the seven of the Global Constraints. Scripts:
  `build: 'vite build'`, `check:build: 'node scripts/check-module-build.mjs'`,
  `check:release: 'node scripts/check-module-build.mjs --release'`, `test: 'vitest run'`, `test:watch: 'vitest'`,
  `test:e2e: 'playwright test'`, `test:e2e:headed: 'playwright test --headed'`, `eslint: 'eslint .'`,
  `eslint-fix: 'eslint . --fix'`.
- `module.json`: `id: 'wiretap-markup'`, `title: 'Wiretap Markup'`, `description: 'Agent tools that mark up a scene map
  with walls, doors and windows through Wiretap.'`, `version: '0.1.0'`, `compatibility: { minimum: '14', verified:
  '14', maximum: '14' }`, `authors: [{ name: 'Solidor', discord: 'solidor' }]`, `esmodules: ['dist/index.js']`,
  `languages: [{ lang: 'en', name: 'English', path: 'lang/en.json' }]`, `relationships: { requires: [{ id: 'wiretap',
  type: 'module' }] }`, `url: 'https://github.com/Solidor777/wiretap-markup'`, `bugs` `<url>/issues`, `manifest`
  `<url>/releases/latest/download/module.json`, `download` `<url>/releases/latest/download/wiretap-markup.zip`,
  `license: 'LICENSE'`. No `styles`, no `socket`.
- `vite.config.mjs`: Wiretap's without Svelte, CSS, fonts, `$shared` and the probe define: `root: 'src/'`,
  `base: '/modules/wiretap-markup/'`, `publicDir: false`, `cacheDir: '../.vite-cache'`, alias `'~/'` to `src/`,
  `build: { outDir: <R>/dist, emptyOutDir: false, sourcemap: true, minify: 'terser', terserOptions: { ecma: 2022 },
  target: ['es2022'], lib: { entry: './index.js', formats: ['es'], fileName: 'index' } }`. One mode only (no e2e
  build: the e2e drives the shipping build through Wiretap).
- Release check: `dist/` may hold only `index.js` and `index.js.map`; log prefixes `Wiretap Markup build check |` and
  `Wiretap Markup release check |`.
- `vitest.config.mjs`: `environment: 'node'`, `globals: true`, `include: ['tests/unit/**/*.test.js']`, alias `'~/'`.
- `eslint.config.js`: Wiretap's `jsdoc` rule set without the Svelte plugin and its rules; ignores `.vite-cache/`,
  `dist/`, `docs/`, `node_modules/`, `test/`, `test-results/`, `playwright-report/`, `debug/`.
- `.gitignore`: `.vite-cache/`, `dist/`, `node_modules/`, `test-results/`, `playwright-report/`, `test/state/`,
  `test/tmp/`, `debug/`, `graphify-out/`, `.idea`, `.DS_Store`.
- The setting: `game.settings.register('wiretap-markup', 'windowStyle', { name:
  'WIRETAP_MARKUP.Settings.WindowStyle.Name', hint: 'WIRETAP_MARKUP.Settings.WindowStyle.Hint', scope: 'world', config:
  true, restricted: true, type: String, choices: { clear: 'WIRETAP_MARKUP.Settings.WindowStyle.Clear', closeup:
  'WIRETAP_MARKUP.Settings.WindowStyle.Closeup', mixed: 'WIRETAP_MARKUP.Settings.WindowStyle.Mixed' }, default:
  'mixed' })`. `readWindowStyle` returns the stored value when it is one of `WINDOW_STYLES`, else `'mixed'`.
- `lang/en.json` texts: Name "Default window style"; Hint "How the agent marks windows when you have not told it:
  clear (sight and light pass), close-up (sight and light pass only near the window), or mixed (the agent decides per
  window)."; Clear "Clear"; Closeup "Close-up"; Mixed "Mixed (the agent decides)".
- `src/index.js`: `Hooks.once('init', () => registerSettings())` (Task 3 adds the Wiretap hook).
- Scans: `noPermanentDelete.test.js` scans `src/`, `scripts/` and `tests/` and allows no `trash` importer;
  `noWallClockBounds.test.js` scans `tests/`.

- [x] **Step 1: Write the failing tests**

```js
// tests/unit/settings.test.js
test('registerSettings registers the world window style setting with mixed as the default', () => {
   const calls = [];
   registerSettings({ register: (...args) => calls.push(args) });
   expect(calls).toEqual([['wiretap-markup', 'windowStyle', expect.objectContaining({
      scope: 'world', config: true, restricted: true, type: String, default: 'mixed',
      choices: {
         clear: 'WIRETAP_MARKUP.Settings.WindowStyle.Clear',
         closeup: 'WIRETAP_MARKUP.Settings.WindowStyle.Closeup',
         mixed: 'WIRETAP_MARKUP.Settings.WindowStyle.Mixed',
      },
   })]]);
});
test('readWindowStyle returns a stored choice and mixed for anything else', () => {
   const read = (value) => readWindowStyle({ get: () => value });
   expect([read('clear'), read('closeup'), read('mixed'), read('bogus'), read(undefined)])
      .toEqual(['clear', 'closeup', 'mixed', 'mixed', 'mixed']);
});
test('every language key the setting names exists in lang/en.json', () => {
   /* walk WIRETAP_MARKUP.Settings.WindowStyle */
});
// tests/unit/moduleBuildCheck.test.js
test('the build check names an esmodules file that does not exist', ...);
test('the release check names dist/extra.js and passes with only index.js and index.js.map', ...);
```

- [x] **Step 2:** Run `npm install`, then `npx vitest run tests/unit/settings.test.js`. Expected: FAIL (module not
  found).
- [x] **Step 3:** Create the files above with the values given.
- [x] **Step 4: Verify.** Run `npm test` (all pass), `npm run build` (writes `dist/index.js` and `dist/index.js.map`),
  `npm run check:release` (prints the `Wiretap Markup release check |` line, exit 0), `npm run eslint` (exit 0).
- [x] **Step 5: Commit** `chore: scaffold wiretap-markup with the window style setting`.

### Task 2: Draft model and edits

The user asked that the agent fix the draft "by small edits" and never re-send the whole answer. This task delivers
the pure data model of the working draft (wall runs with openings) and the eight edit operations, with no Foundry
dependency.

**Files:**
- Create: `src/draft/geometry.js`, `src/draft/model.js`, `src/draft/store.js`
- Test: `tests/unit/geometry.test.js`, `tests/unit/model.test.js`, `tests/unit/store.test.js`

**Interfaces:**
- Consumes: `MarkupError(code, text)` from `src/errors.js`.
- Produces:
  - `geometry.js` (a polyline is a flat number array `[x0, y0, x1, y1, ...]`):
    `polylineLength(points: number[]): number`;
    `projectOnPolyline(points: number[], x: number, y: number):
    { offset: number, distance: number, x: number, y: number }`
    (nearest point on the polyline, its arc-length offset from the first point, its distance from `(x, y)`);
    `pointAtOffset(points: number[], offset: number): { x: number, y: number }` (offset clamped to the length);
    `slicePolyline(points: number[], from: number, to: number): number[]` (the sub-polyline between two offsets).
  - `model.js` typedefs and functions:

```js
/** @typedef {'wall' | 'fence' | 'curtain'} RunKind */
/** @typedef {'unknown' | 'door' | 'secret' | 'window' | 'gap'} OpeningKind */
/**
 * @typedef {object} Opening
 * @property {string} id - `o<n>`.
 * @property {number} from - Arc-length offset of the start along the run, scene px, 0.1 precision.
 * @property {number} to - Offset of the end; to - from >= 1.
 * @property {OpeningKind} kind
 * @property {'clear' | 'closeup'} [style] - Windows only.
 * @property {number} [spaces] - Windows only: close-up distance in spaces, 0.25 to 20.
 * @property {[number, number]} [inside] - Windows only: a scene point on the inside of the window.
 */
/**
 * @typedef {object} Run
 * @property {string} id - `r<n>`.
 * @property {RunKind} kind
 * @property {number[]} points - Integer scene coordinates, at least two points.
 * @property {Opening[]} openings - Sorted by `from`, never overlapping.
 * @property {'high' | 'low'} [confidence] - Set only by the detector.
 */
/** @typedef {{ runs: Run[], nextRun: number, nextOpening: number, source: 'trace' | 'draft' }} Draft */
/** @typedef {{ op: string, id?: string, with?: string, at?: number, points?: number[], kind?: string,
 *    style?: string, spaces?: number, inside?: number[] }} EditOp */
/** @typedef {{ width: number, height: number, gridSize: number }} EditBounds - canvas size incl. padding, space px */
// { wall: ['unknown','door','secret','window','gap'], fence: ['unknown','door','gap'],
//   curtain: ['unknown','gap'] }
export const OPENING_KINDS_BY_RUN;
export function createDraft(source = 'trace'): Draft; // { runs: [], nextRun: 1, nextOpening: 1, source }
export function applyEdits(draft: Draft, ops: EditOp[], bounds: EditBounds): { draft: Draft, created: string[] };
export function countOpenings(draft: Draft): number;
```

  - `store.js`: `draftKey(sceneId: string, levelId: string): string` (``${sceneId}.${levelId}``);
    `createDraftStore(): { get(key: string): Draft | undefined, set(key: string, draft: Draft): void }`; the module
    singleton `draftStore = createDraftStore()`.

**The operations** (applied in order on a `structuredClone`; the first failing op throws
`MarkupError(code, `ops[${i}] <text>`)` and the caller's draft is unchanged):

- `add`: fields `points` (even count, at least 4), `kind` (wall, fence, curtain; default wall). New run `r<n>`, points
  rounded to integers. Codes: `POINTS_INVALID`, `POINT_OUTSIDE`, `KIND_INVALID`.
- `delete`: fields `id` of a run or an opening. Removes the run with its openings, or the opening (the wall closes over
  it). Codes: `ID_UNKNOWN`.
- `move`: fields `id` (run), `at`, `points: [x, y]`. Moves point `at`. Codes: `ID_UNKNOWN`, `INDEX_INVALID`,
  `POINTS_INVALID`, `POINT_OUTSIDE`, `OPENING_DISPLACED`, `OPENING_OVERLAP`.
- `insert`: fields `id` (run), `at` (0 to point count), `points: [x, y]`. Inserts the point so it becomes index `at`
  (count appends). Codes: as `move`.
- `split`: fields `id` (run), `at` (1 to count - 2). Run keeps points 0..at; new run `r<n>` of the same kind gets
  at..end; openings past the cut move with offsets reduced. Codes: `INDEX_INVALID`, `SPLIT_THROUGH_OPENING`.
- `join`: fields `id`, `with` (runs). Joins the closest pair of ends into run `id`; `with` is removed; ends 1 px or more
  apart get a connecting segment; openings keep their scene positions. Codes: `ID_UNKNOWN`, `KIND_MISMATCH`.
- `set`: fields `id` of a run with `kind`; or of an opening with any of `kind`, `style`, `spaces`, `inside`. Changes the
  fields; `style`, `spaces`, `inside` only on a window. Codes: `KIND_INVALID`, `FIELD_INVALID`.
- `opening`: fields `id` (run), `points: [x0, y0, x1, y1]`, `kind` (default unknown). Adds `o<n>` between the
  projections of the two points. Codes: `OPENING_OFF_RUN`, `OPENING_OVERLAP`, `POINTS_INVALID`, `POINT_OUTSIDE`,
  `KIND_INVALID`.
- any other name: fields none. Refused. Codes: `OP_INVALID`.

Rules: a point outside `[0, width] x [0, height]` is `POINT_OUTSIDE`; an opening kind not in
`OPENING_KINDS_BY_RUN[run.kind]` is `KIND_INVALID` (also when a run's new kind would disallow an existing opening);
`OPENING_OFF_RUN` when an opening end projects more than `gridSize / 2` from the run; after `move` or `insert` each
opening of the run is re-projected from its old end positions and the op is `OPENING_DISPLACED` when an end lands more
than `gridSize / 2` away; ids come from `nextRun` / `nextOpening` and are never reused in a draft; `created` lists new
ids in op order.

- [x] **Step 1: Write the failing tests** (bounds `{ width: 1000, height: 800, gridSize: 50 }` unless named):

```js
test('projectOnPolyline gives the arc-length offset on an L-shaped polyline', () => {
   expect(projectOnPolyline([0, 0, 100, 0, 100, 100], 110, 50)).toEqual({ offset: 150, distance: 10, x: 100, y: 50 });
});
test('slicePolyline cuts across a bend', () => {
   expect(slicePolyline([0, 0, 100, 0, 100, 100], 50, 150)).toEqual([50, 0, 100, 0, 100, 50]);
});
test('add creates r1 with rounded points and the default wall kind', () => {
   const { draft, created } = applyEdits(createDraft(), [{ op: 'add', points: [10.4, 20.6, 300, 20] }], bounds);
   expect(created).toEqual(['r1']);
   expect(draft.runs[0]).toEqual({ id: 'r1', kind: 'wall', points: [10, 21, 300, 20], openings: [] });
});
test('a failing op leaves the draft unchanged and names its index', () => {
   const start = createDraft();
   expect(() => applyEdits(start, [{ op: 'add', points: [0, 0, 10, 0] }, { op: 'delete', id: 'r9' }], bounds))
      .toThrow(/^ID_UNKNOWN: ops\[1\]/);
   expect(start.runs).toEqual([]);
});
test('add refuses a point outside the canvas', ...);                 // POINT_OUTSIDE
test('opening adds o1 at the projected offsets and set makes it a door', ...); // from 100, to 140 on [0,0,400,0]
test('a window opening takes style, spaces and inside; a door refuses style', ...); // FIELD_INVALID
test('a fence refuses a window opening and a curtain refuses a door', ...);   // KIND_INVALID
test('overlapping openings are refused', ...);                                 // OPENING_OVERLAP
test('split moves later openings to the new run with reduced offsets', ...);
test('split through an opening is refused', ...);                              // SPLIT_THROUGH_OPENING
test('join reverses a run when needed and keeps opening scene positions', ...);
test('join refuses runs of different kinds', ...);                             // KIND_MISMATCH
test('move that drags an opening more than half a space away is refused', ...); // OPENING_DISPLACED
test('delete of an opening closes the wall; delete of a run removes its openings', ...);
test('ids are never reused after a delete', ...);
// store.test.js
test('drafts of two scene and level keys stay apart', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/geometry.test.js tests/unit/model.test.js tests/unit/store.test.js`.
  Expected: FAIL (modules not found).
- [x] **Step 3:** Implement the three files with the signatures above.
- [x] **Step 4:** Run the same command, then `npm test` and `npm run eslint`. Expected: all pass, exit 0.
- [x] **Step 5: Commit** `feat: draft model with wall runs, openings and small edits`.

### Task 3: Scene target, tool registration and map_edit

The user asked for an add-on that proves Wiretap's add-on framework; the agent works on one scene and one level and
edits the draft by id. This task delivers scene and level resolution, the registration of this module's tools through
Wiretap's hook, and the `map_edit` tool (which also lets an agent trace a map with no draft).

**Read first:** `W/examples/spell-text-plugin/index.js` and `spellCardTool.js` (how an add-on registers and returns
images), `W/tests/e2e/plugin-fixture/index.js`, `FV/common/documents/scene.mjs` lines 245-275 (`initialLevel`),
`FV/client/documents/scene.mjs` lines 476-520 (`getDimensions`: `sceneX`, `sceneY`, `sceneWidth`, `sceneHeight`,
`size`, `distance`, `width`, `height`), `FV/common/documents/level.mjs` `defineSchema` (`background.src`,
`textures`).

**Files:**
- Create: `src/scene/target.js`, `src/tools/args.js`, `src/tools/mapEdit.js`, `src/tools/index.js`,
  `src/tools/register.js`
- Modify: `src/index.js` (add the Wiretap hook)
- Test: `tests/unit/target.test.js`, `tests/unit/register.test.js`, `tests/unit/mapEdit.test.js`

**Interfaces:**
- Consumes: `applyEdits`, `createDraft`, `countOpenings` (Task 2); `draftStore`, `draftKey` (Task 2);
  `MarkupError`, `MODULE_ID`, `SUPPORTED_API_VERSION`, `warn` (Task 1).
- Produces:

```js
/**
 * @typedef {object} MapTarget
 * @property {object} scene - The Scene document.
 * @property {object} level - The Level document.
 * @property {string} sceneId
 * @property {string} levelId
 * @property {string} key - draftKey(sceneId, levelId).
 * @property {{ x: number, y: number, width: number, height: number }} rect - sceneX, sceneY, sceneWidth, sceneHeight.
 * @property {{ width: number, height: number }} canvasSize - dimensions.width / height (padding included).
 * @property {number} gridSize - dimensions.size, scene px per space.
 * @property {number} distance - dimensions.distance, grid distance units per space.
 * @property {string} units - scene.grid.units.
 */
export function resolveTarget(args: { scene?: string, level?: string }, env = globalThis): MapTarget;
export function requireBackground(target: MapTarget): string; // the level background src
// src/tools/args.js
export const SCENE_ARG; // { type: 'string', minLength: 1, maxLength: 64 }
export const LEVEL_ARG; // same bounds
// src/tools/index.js
/** @typedef {{ definition: object, handler: (args: object, ctx: object) => Promise<unknown> }} MarkupTool */
export const MARKUP_TOOLS: MarkupTool[]; // [mapEditTool] now; later tasks append
// src/tools/register.js
export async function registerMarkup(api, tools = MARKUP_TOOLS): Promise<{ tools: object[], skill: object | null }>;
// src/tools/mapEdit.js
export const mapEditTool: MarkupTool;
export async function mapEditHandler(args, ctx, deps = { resolve: resolveTarget, store: draftStore }):
   Promise<{ applied: number, created: string[], runs: number, openings: number }>;
```

**Rules and values:**
- `resolveTarget`: `args.scene` → `env.game.scenes.get(id)`, else `env.game.scenes.viewed`; none →
  `SCENE_NOT_FOUND` ("No scene <id>." or "No scene is being viewed; pass scene."). `args.level` →
  `scene.levels.get(id)`, else `scene.initialLevel`; none → `LEVEL_NOT_FOUND`. Fields from `scene.dimensions`.
- `requireBackground`: empty `level.background.src` → `NO_BACKGROUND` ("The level has no background image.");
  `level.textures` other than anchorX 0.5, anchorY 0.5, offsetX 0, offsetY 0, fit `'fill'`, scaleX 1, scaleY 1,
  rotation 0 → `BACKGROUND_TRANSFORMED` ("The level background is moved, scaled, rotated or not set to fill; reset
  its placement."). The tools map image pixels onto `rect`, which holds only for that default placement.
- `registerMarkup`: when `api.apiVersion !== 1` it warns `Wiretap plugin API version <n> is not supported; this module
  supports version 1` and registers nothing; otherwise it calls `api.registerTool({ ...definition, moduleId:
  'wiretap-markup', handler })` for each tool in order and warns `Wiretap refused <name>: <reason>` for a refusal. It
  returns the outcomes (`skill` stays `null` until Task 13).
- `src/index.js` adds `Hooks.once('wiretap.registerTools', (api) => registerMarkup(api))`.
- `map_edit` definition (exact):

```js
{
   name: 'map_edit',
   version: '1.0.0',
   description: 'Edit the map markup draft by id: add, delete, move, insert, split, join, set kind, add an opening. '
      + 'Ops apply in order, all or none.',
   requires: 'api',
   mutates: false,
   strictNested: true,
   inputSchema: {
      type: 'object',
      properties: {
         scene: SCENE_ARG,
         level: LEVEL_ARG,
         ops: {
            type: 'array', minItems: 1, maxItems: 100,
            items: {
               type: 'object',
               properties: {
                  op: { type: 'string', enum: ['add', 'delete', 'move', 'insert', 'split', 'join', 'set', 'opening'] },
                  id: { type: 'string', minLength: 1, maxLength: 12 },
                  with: { type: 'string', minLength: 1, maxLength: 12 },
                  at: { type: 'integer', minimum: 0, maximum: 10000 },
                  points: { type: 'array', minItems: 2, maxItems: 400, items: { type: 'number' } },
                  kind: { type: 'string', enum: ['wall', 'fence', 'curtain', 'door', 'secret', 'window', 'gap'] },
                  style: { type: 'string', enum: ['clear', 'closeup'] },
                  spaces: { type: 'number', minimum: 0.25, maximum: 20 },
                  inside: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } },
               },
               required: ['op'],
               additionalProperties: false,
            },
         },
      },
      required: ['ops'],
      additionalProperties: false,
   },
}
```

- `mapEditHandler`: resolve the target (no background needed), take the stored draft or `createDraft('trace')`, apply
  with `{ width: canvasSize.width, height: canvasSize.height, gridSize }`, store under `target.key`, return
  `{ applied: ops.length, created, runs: draft.runs.length, openings: countOpenings(draft) }`.

- [x] **Step 1: Write the failing tests**

```js
// target.test.js: a fake env { game: { scenes: { get, viewed } } } with a scene whose dimensions are
// { sceneX: 250, sceneY: 200, sceneWidth: 1000, sceneHeight: 800, size: 50, distance: 5, width: 1500, height: 1200 }
test('resolveTarget defaults to the viewed scene and its initial level', () => {
   expect(resolveTarget({}, env)).toMatchObject({ sceneId: 'S1', levelId: 'L1', key: 'S1.L1',
      rect: { x: 250, y: 200, width: 1000, height: 800 }, canvasSize: { width: 1500, height: 1200 }, gridSize: 50,
      distance: 5 });
});
test('an unknown scene id and an unknown level id are refused', ...);   // /^SCENE_NOT_FOUND/, /^LEVEL_NOT_FOUND/
test('no viewed scene and no scene argument is refused', ...);           // /^SCENE_NOT_FOUND/
test('requireBackground refuses a missing background', ...);             // /^NO_BACKGROUND/
// one case per field: /^BACKGROUND_TRANSFORMED/
test('requireBackground refuses each non-default placement field', ...);
// register.test.js
test('registerMarkup registers every tool with the module id and its handler', ...);
test('registerMarkup registers nothing on another api version and warns once', ...);
test('a refused tool is warned and the others still register', ...);
// mapEdit.test.js (fake resolve returning a MapTarget, a createDraftStore() store)
test('map_edit with no draft starts a trace draft and returns the counts', async () => {
   expect(await mapEditHandler({ ops: [{ op: 'add', points: [300, 300, 600, 300] }] }, {}, deps))
      .toEqual({ applied: 1, created: ['r1'], runs: 1, openings: 0 });
   expect(deps.store.get('S1.L1').source).toBe('trace');
});
test('map_edit keeps a separate draft per scene and level key', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/target.test.js tests/unit/register.test.js tests/unit/mapEdit.test.js`.
  Expected: FAIL.
- [x] **Step 3:** Implement the files above.
- [x] **Step 4:** Run `npm test`, `npm run eslint`, `npm run build`, `npm run check:release`. Expected: all pass.
- [x] **Step 5: Commit** `feat: register map_edit through the Wiretap hook`.

### Task 4: map_view

The user asked that the agent "see a map in useful views". This task delivers `map_view`: one PNG of the whole map, a
quarter or a pixel region, with a view-only lattice labelled in scene coordinates in the margins, and an optional
overlay of the draft or of the scene's walls, numbered and coloured by kind.

**Read first:** `W/examples/spell-text-plugin/spellCardTool.js` (canvas, `toDataURL`, `ctx.shape.images`),
`W/examples/spell-text-plugin/README.md` ("Returning an image"), `FV/common/documents/wall.mjs` `defineSchema`,
`FV/common/constants.mjs` lines 1446-1497 (`EDGE_SENSE_TYPES`, `EDGE_DIRECTIONS`).

**Files:**
- Create: `src/view/plan.js`, `src/view/walls.js`, `src/view/render.js`, `src/view/encode.js`,
  `src/scene/background.js`, `src/tools/mapView.js`
- Modify: `src/tools/index.js` (append `mapViewTool`)
- Test: `tests/unit/plan.test.js`, `tests/unit/walls.test.js`, `tests/unit/encode.test.js`, `tests/unit/mapView.test.js`

**Interfaces:**
- Consumes: `resolveTarget`, `requireBackground`, `MapTarget`, `SCENE_ARG`, `LEVEL_ARG`, `MARKUP_TOOLS` (Task 3);
  `draftStore`, `Run` (Task 2); `MarkupError` (Task 1).
- Produces:

```js
// src/view/plan.js
export const VIEW_MAX_SIDE = 1280;  // longest side of the whole image, margins included
export const MARGIN_TOP = 20;       // label band above the map, image px
export const MARGIN_LEFT = 44;      // label band left of the map, image px
export const LATTICE_STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
/** @typedef {{ x: number, y: number, width: number, height: number }} Region */
export function viewRegion(target: MapTarget, args: { area?: string, region?: number[] }): Region;
export function planView(region: Region, factor = 1): { scale: number, mapWidth: number, mapHeight: number,
   imageWidth: number, imageHeight: number }; // scale = image px per scene px
export function latticeStep(region: Region): number; // smallest LATTICE_STEPS entry >= longest side / 12
export function latticeLines(start: number, length: number, step: number): number[]; // multiples of step inside
// src/view/walls.js
export function wallKind(wall: { move: number, sight: number, light: number, door: number }):
   'wall' | 'fence' | 'curtain' | 'door' | 'secret' | 'window';
export const KIND_COLORS; // below
export function wallsOnLevel(scene, levelId: string): object[]; // scene.walls whose levels is empty or holds levelId
// src/view/encode.js
export const IMAGE_BASE64_MAX = 880000;
export const SHRINK = 0.85;
export const ENCODE_TRIES = 6;
export async function encodeWithin(render: (factor: number) => { toDataURL(type: string): string },
   budget = IMAGE_BASE64_MAX): Promise<{ data: string, factor: number }>;
// src/view/render.js
export function drawView(document, image, target: MapTarget, region: Region, plan, overlay:
   { runs?: Run[], walls?: object[] }): HTMLCanvasElement;
// src/scene/background.js
export async function loadImage(document, src: string): Promise<HTMLImageElement>;
// src/tools/mapView.js
export const mapViewTool: MarkupTool;
export async function mapViewHandler(args, ctx, deps = { resolve: resolveTarget, store: draftStore, loadImage,
   drawView, encodeWithin });
```

**Rules and values:**
- `viewRegion`: `area` `'whole'` (the default) is `rect`; `'nw' | 'ne' | 'sw' | 'se'` is that quarter of `rect` reaching
  one space (`gridSize`) past the middle on both axes, clipped to `rect`; `region: [x, y, w, h]` is clipped to the
  canvas `[0, canvasSize]`; both `area` and `region` → `ARGS_CONFLICT`; a region with no area left after clipping →
  `REGION_INVALID`.
- `planView`: `scale = factor * min(1, (VIEW_MAX_SIDE - MARGIN_LEFT) / width, (VIEW_MAX_SIDE - MARGIN_TOP) / height)`;
  `mapWidth = round(width * scale)`, `imageWidth = mapWidth + MARGIN_LEFT`, same for height with `MARGIN_TOP`. A view
  is never enlarged past scale 1.
- Drawing (`drawView`): white margins; the map region from the background image, whose natural pixels fill `rect`
  (source x = (region.x - rect.x) * naturalWidth / rect.width); parts of the region outside `rect` filled `#999999`;
  lattice lines at `latticeLines` in `rgba(255, 0, 255, 0.45)`, 1 px; each line's scene coordinate as a label in the
  margin, `12px sans-serif`, black. Overlay: runs as 3 px lines in their kind colour (low confidence dashed `[8, 6]`),
  openings as 5 px lines over their run in their kind colour, labels (run id at the run's middle offset, opening id at
  its middle) in `bold 11px sans-serif` black on a white box. Walls overlay: each wall of `wallsOnLevel` coloured by
  `wallKind`, labelled `w<n>` by its 1-based position among the level's walls. Only items that cross the region are
  drawn and counted.
- `KIND_COLORS`: wall `#ff3030`, fence `#ffd000`, curtain `#00c8ff`, door `#30d030`, secret `#b040ff`, window `#3070ff`,
  gap `#c0c0c0`, unknown `#ff40ff`.
- `wallKind`, checked in this order: `door === 1` door; `door === 2` secret; `sight === 30` window (both halves of a
  close-up window); `move === 20 && sight === 20` wall; `move === 20 && sight === 0 && light === 0` fence (a clear
  window is the same Foundry wall as a fence, so the walls overlay shows it as fence); `move === 0` curtain; anything
  else wall.
- `encodeWithin`: factor starts at 1; the data is `toDataURL('image/png')` without its `data:image/png;base64,`
  prefix; data at most `budget` characters is returned; otherwise factor `*= SHRINK` and redraw, `ENCODE_TRIES`
  renders in all; then `VIEW_TOO_LARGE`.
- `loadImage`: `new Image()` from `document`'s window, `src` as stored (Foundry serves it from the same origin),
  `await image.decode()`; failure → `BACKGROUND_UNREADABLE` ("The background image could not be loaded: <src>").
- `map_view` definition: `name: 'map_view'`, `version: '1.0.0'`, `requires: 'dom'`, `mutates: false`,
  `description: 'One PNG view of the scene map with a scene-pixel lattice: area whole|nw|ne|sw|se or region [x,y,w,h];
  overlay draft|walls|none.'`, properties `scene`, `level`, `area: { type: 'string', enum: ['whole', 'nw', 'ne', 'sw',
  'se'] }`, `region: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'number' } }`, `overlay: { type:
  'string', enum: ['draft', 'walls', 'none'] }` (default `'draft'`), `additionalProperties: false`.
- Result: `ctx.shape.images({ scene, level, region: [x, y, w, h], scale, step, overlay, shown }, [{ data, mimeType:
  'image/png' }])` where `scale` is scene px per image px rounded to 3 decimals (`1 / planScale`) and `shown` the
  number of runs or walls drawn.

- [x] **Step 1: Write the failing tests**

```js
// target used: rect { x: 250, y: 200, width: 1000, height: 800 }, canvasSize { width: 1500, height: 1200 }, gridSize 50
test('the whole area is the scene rectangle', () => {
   expect(viewRegion(target, {})).toEqual({ x: 250, y: 200, width: 1000, height: 800 });
});
test('a quarter reaches one space past the middle', () => {
   expect(viewRegion(target, { area: 'se' })).toEqual({ x: 700, y: 550, width: 550, height: 450 });
});
test('a region is clipped to the canvas and an empty one is refused', ...); // REGION_INVALID
test('area and region together are refused', ...);                           // ARGS_CONFLICT
test('planView fits the longest side with margins into 1280 px and never enlarges', () => {
   expect(planView({ x: 0, y: 0, width: 4000, height: 2000 })).toMatchObject({ imageWidth: 1280, mapWidth: 1236 });
   expect(planView({ x: 0, y: 0, width: 300, height: 200 }))
      .toMatchObject({ scale: 1, imageWidth: 344, imageHeight: 220 });
});
test('latticeStep picks the smallest listed step at least a twelfth of the longest side', () => {
   expect([latticeStep({ width: 1000, height: 800 }), latticeStep({ width: 3500, height: 3500 })]).toEqual([100, 500]);
});
test('wallKind reads each Foundry combination this module writes', ...); // one case per table row
test('encodeWithin shrinks until the PNG fits and reports the factor', async () => {
   const sizes = [1_200_000, 1_000_000, 870_000];
   const render = () => ({ toDataURL: () => 'data:image/png;base64,' + 'A'.repeat(sizes.shift()) });
   const out = await encodeWithin(render);
   expect([out.data.length, out.factor]).toEqual([870_000, 0.85 * 0.85]);
});
test('encodeWithin refuses after six renders that do not fit', ...);        // VIEW_TOO_LARGE, render called 6 times
test('map_view returns the result fields and one PNG image through ctx.shape.images', ...); // fake deps, fake ctx
test('map_view refuses a level with no background before loading anything', ...);       // NO_BACKGROUND
```

- [x] **Step 2:** Run `npx vitest run tests/unit/plan.test.js tests/unit/walls.test.js tests/unit/encode.test.js
  tests/unit/mapView.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the files above; append `mapViewTool` to `MARKUP_TOOLS` (order: `map_view`, `map_edit`).
- [x] **Step 4:** Run `npm test`, `npm run eslint`, `npm run build`. Expected: all pass. (Drawing is checked by the
  e2e in Task 6: happy-dom has no 2D canvas, so no unit test draws.)
- [x] **Step 5: Commit** `feat: map_view with lattice and overlays`.

### Task 5: map_commit

The user asked that the draft be written to the scene as Foundry walls, that hand-made walls stay unless the user
says otherwise, that the agent ask before committing over many hand-made walls, and that windows be clear or close-up
by the Default window style setting. This task delivers the run-to-wall mapping and `map_commit`.

**Read first:** `FV/common/documents/wall.mjs` `defineSchema` (`c`, `levels`, `move`, `sight`, `light`, `sound`, `dir`,
`door`, `ds`, `threshold`), `FV/common/constants.mjs` lines 1446-1497, `FV/client/canvas/geometry/edges/edge.mjs`
lines 238-242 (`orientPoint`) and `foundry.utils.orient2dFast` in `FV/common/utils/` (find it with a search), and in
`W/src/bridge/scripts/writes.js` the doc blocks of `createDocuments` (line 652 on) and `deleteDocuments` (line 1444
on): `ctx.core.createDocuments({ documentName, parentUuid, data })` returns one row `{ uuid, name, type }` per
document; `ctx.core.deleteDocuments({ uuids, reason })` asks the GM under Wiretap's Map deletes permission (Ask by
default, once per call however many deletes) and throws an error with a `code` (`APPROVAL_DENIED`, `GATE_DENIED` under
Always deny, ...) when refused.

**Files:**
- Create: `src/commit/wallData.js`, `src/commit/commit.js`, `src/tools/mapCommit.js`
- Modify: `src/tools/index.js` (append `mapCommitTool`)
- Test: `tests/unit/wallData.test.js`, `tests/unit/commit.test.js`

**Interfaces:**
- Consumes: `Run`, `Opening`, `Draft`, `slicePolyline`, `polylineLength`, `draftStore` (Task 2); `MapTarget`,
  `resolveTarget` (Task 3); `wallsOnLevel` (Task 4); `readWindowStyle`, `FLAG_SCOPE`, `MarkupError` (Task 1).
- Produces:

```js
// src/commit/wallData.js
export function outsideDirection(a: { x, y }, b: { x, y }, inside: { x, y }): 1 | 2 | null;
// opening.spaces ?? (to - from <= gridSize ? 1 : 2)
export function windowSpaces(opening: Opening, gridSize: number): number;
export function commitBlockers(runs: Run[], windowStyle: string): { unknown: string[], unstyled: string[] };
export function runsToWallData(runs: Run[], options: { levelId: string, gridSize: number, distance: number,
   windowStyle: 'clear' | 'closeup' | 'mixed' }): object[];
// src/commit/commit.js
export const COMMIT_CHUNK = 500;
export const OTHER_WALLS_ASK_LIMIT = 20;
export function levelWalls(scene, levelId: string): { own: object[], other: object[] };
/** @typedef {{ created: number, deleted: number, keptModule: number, keptOther: number, progress: string[],
 *    deleteError?: string, note?: string }} CommitResult */
export async function commitDraft({ target, draft, core, windowStyle, userAsked = false, removeOtherWalls = false,
   reason }): Promise<CommitResult>;
// src/tools/mapCommit.js
export const mapCommitTool: MarkupTool;
```

**Wall fields** (every wall: `c` = the piece's two ends rounded to integers, `levels: [levelId]`,
`flags: { 'wiretap-markup': { run } }`, plus `opening` in the flag for opening pieces; a piece whose rounded ends are
equal is dropped):

| Piece | move | sight | light | sound | door | ds | dir | threshold |
|---|---|---|---|---|---|---|---|---|
| wall run | 20 | 20 | 20 | 20 | 0 | 0 | 0 | none |
| fence run | 20 | 0 | 0 | 0 | 0 | 0 | 0 | none |
| curtain run | 0 | 20 | 20 | 0 | 0 | 0 | 0 | none |
| door (on wall) / gate (door on fence) | as its run | | | | 1 | 0 | 0 | none |
| secret door (on wall) | as wall | | | | 2 | 0 | 0 | none |
| clear window | 20 | 0 | 0 | 0 | 0 | 0 | 0 | none |
| close-up window, no inside side | 20 | 30 | 30 | 0 | 0 | 0 | 0 | `threshold d` |
| close-up window, inside side: wall A | 20 | 0 | 0 | 0 | 0 | 0 | 0 | none |
| close-up window, inside side: wall B (same `c`) | 0 | 30 | 30 | 0 | 0 | 0 | `outsideDirection` | `threshold d` |
| gap | no wall | | | | | | | |

`d = windowSpaces(opening, gridSize) * distance`. A `threshold d` cell is `{ sight: d, light: d, sound: null,
attenuation: false }`. A window's style is `opening.style`, else the setting when it is `clear` or `closeup`; with the
setting `mixed` an unstyled window is a blocker. `outsideDirection` computes Foundry's `orient2dFast(a, b, inside) =
(a.y - inside.y) * (b.x - inside.x) - (a.x - inside.x) * (b.y - inside.y)` (check it against the Foundry source):
negative means the inside is on the LEFT side (`orientPoint`). Foundry's sight sweep ignores a one-sided edge for a
viewer on the side equal to `dir`, so `dir` names the side of the inside point: negative returns 1 (LEFT), positive
returns 2 (RIGHT); zero (inside point on the line) returns `null` and the window is written as the two-way single wall.
Wall B therefore blocks sight looking in and leaves sight looking out clear (the owner's mixed-mode rule).

**Commit order** (`commitDraft`):
1. No draft or no runs → `DRAFT_EMPTY`.
2. `commitBlockers`: unknown openings → `OPENING_UNCLASSIFIED` naming up to 10 ids; unstyled windows under `mixed` →
   `WINDOW_STYLE_NEEDED` naming up to 10 ids ("Default window style is mixed: set style on each window").
3. `levelWalls`: the walls of `wallsOnLevel`; `own` = those with a `flags['wiretap-markup']`
   entry; `other` = the rest that have exactly one level (the chosen one). A wall with no level or with several levels
   also applies to other levels, so it is in neither list: it is not counted and not deleted. Both lists are taken
   before anything is written.
4. `other.length > 20` and not `userAsked` → `OTHER_WALLS_ASK` ("The level has <n> walls this module did not make; ask
   the user, then call again with userAsked: true.").
5. Create `runsToWallData(...)` in chunks of 500 with `core.createDocuments({ documentName: 'Wall', parentUuid:
   scene.uuid, data })`; push `create <done>/<total>` after each chunk. A throw → `COMMIT_FAILED` ("<done> of <total>
   walls created, then: <message>").
6. Delete `own` (plus `other` when `removeOtherWalls`) by uuid in chunks of 500 with `core.deleteDocuments({ uuids,
   reason })`, `reason` = the argument or "Replace <n> walls Wiretap Markup made earlier on <scene name>, level <level
   name>." (with `removeOtherWalls`: "Replace <n> walls Wiretap Markup made earlier and remove <m> other walls on <scene
   name>, level <level name>."; cut to 500 characters); push `delete <done>/<total>`. A throw stops the deletes: the
   result gets `deleteError` (the error's code and message, as `<code>: <message>`, the message cut to a bounded length)
   and `note: 'The scene keeps the old and the new walls until the old ones are deleted. Call map_commit again once the
   user allows it.'`. Missing walls are worse than duplicates, so nothing is rolled back.
7. Return the `CommitResult` (`keptModule` = own walls not deleted, `keptOther` = other walls not deleted).

- `map_commit` definition: `name: 'map_commit'`, `version: '1.0.0'`, `requires: 'api'`, `mutates: true`,
  `description: 'Write the draft to the scene as walls, replacing walls this module made before. Hand-made walls stay
  unless removeOtherWalls.'`, properties `scene`, `level`, `userAsked: { type: 'boolean' }`,
  `removeOtherWalls: { type: 'boolean' }`, `reason: { type: 'string', minLength: 1, maxLength: 500 }`,
  `additionalProperties: false`. The handler reads the draft under `target.key` and `readWindowStyle()`.

- [x] **Step 1: Write the failing tests**

```js
// wallData.test.js: options { levelId: 'L1', gridSize: 50, distance: 5, windowStyle: 'clear' }
test('a wall run with a door becomes wall, door, wall pieces with the module flag', () => {
   const run = {
      id: 'r1',
      kind: 'wall',
      points: [0, 0, 300, 0],
      openings: [{ id: 'o1', from: 100, to: 140, kind: 'door' }],
   };
   const walls = runsToWallData([run], options);
   expect(walls.map((w) => [w.c, w.door, w.move, w.sight])).toEqual([
      [[0, 0, 100, 0], 0, 20, 20], [[100, 0, 140, 0], 1, 20, 20], [[140, 0, 300, 0], 0, 20, 20]]);
   expect(walls[1].flags).toEqual({ 'wiretap-markup': { run: 'r1', opening: 'o1' } });
   expect(walls.every((w) => w.levels.length === 1 && w.levels[0] === 'L1')).toBe(true);
});
test('a gap writes no wall and a bent run splits at its bend', ...);
test('fence and curtain runs and a gate take their table fields', ...);
test('a close-up window with an inside point becomes a movement wall and a one-sided sight wall', () => {
   // run [0,0,300,0]; window o1 100..140 style closeup, no spaces (40 <= 50: 1 space), inside [120, 50]
   // expect wall A { move 20, sight 0, light 0 } and wall B { move 0, sight 30, light 30, dir: 1 or 2 per the formula,
   //   threshold: { sight: 5, light: 5, sound: null, attenuation: false } }, both c [100, 0, 140, 0]
});
test('a close-up window with no inside point is one two-way proximity wall', ...);
test('a window wider than one space defaults to 2 spaces', ...);              // threshold 10
test('outsideDirection matches Foundry orient2dFast on both sides and is null on the line', ...);
test('commitBlockers lists unknown openings and, under mixed only, unstyled windows', ...);
// commit.test.js: a fake core recording calls; a fake scene { uuid, name, walls: [...] }
// 1200 walls: create 500/1200 ... 1200/1200
test('commit creates in chunks of 500 and reports each chunk', ...);
test('commit deletes only the walls this module made on this level', ...);   // other, no-level, multi-level walls kept
test('walls with no level or several levels are neither counted nor deleted', ...); // not in other
test('more than 20 other walls refuses without userAsked and proceeds with it', ...); // /^OTHER_WALLS_ASK/
test('removeOtherWalls deletes the other walls of the level too', ...);
// deleteError, note, keptModule = old count
test('a denied delete keeps both sets and says so', ...);
test('a second commit after a denied delete removes both earlier sets and keeps its own', ...);
test('a create failure names how far it got', ...);                          // /^COMMIT_FAILED: 500 of 1200/
test('an unknown opening blocks the commit before anything is written', ...); // no core call
```

- [x] **Step 2:** Run `npx vitest run tests/unit/wallData.test.js tests/unit/commit.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the files above; append `mapCommitTool` to `MARKUP_TOOLS`.
- [x] **Step 4:** Run `npm test`, `npm run eslint`, `npm run build`. Expected: all pass.
- [x] **Step 5: Commit** `feat: map_commit writes the draft as flagged walls`.

### Task 6: e2e harness and the tool e2e

The user asked for a module that proves Wiretap's add-on framework, so its tools are tested through the real route:
Foundry v14 on :30000 with the shared `test-titan` world, Wiretap built and enabled, Wiretap's e2e gate sidecar, and an
MCP client. This task delivers that harness, a synthetic test map, and the e2e of registration, `map_edit` and
`map_view`.

**Read first:** `W/playwright.config.mjs`, `W/scripts/e2e-foundry-server.mjs`, `W/scripts/lib/superviseServer.mjs`,
`W/tests/e2e/global-setup.js`, `global-teardown.js`, `fixtures.js`, `users.js`, `ports.js`, `sidecar.js`, `gates.js`,
`pluginFixture.js`, `pluginTools.spec.js` (how a spec enables a module, records and restores the world's module
configuration and settings, starts the gate sidecar and connects the MCP client), `W/tests/e2e/gateSidecar.mjs`, and
`FV/common/documents/scene.mjs` lines 180-200 (how v14 moves a scene's `background.src` onto its first level).

**Files:**
- Create: `playwright.config.mjs`, `scripts/e2e-foundry-server.mjs`, `scripts/lib/superviseServer.mjs`,
  `tests/e2e/global-setup.js`, `tests/e2e/global-teardown.js`, `tests/e2e/fixtures.js`, `tests/e2e/users.js`,
  `tests/e2e/ports.js`, `tests/e2e/paths.js`, `tests/e2e/sidecar.js`, `tests/e2e/worldState.js`, `tests/e2e/scenes.js`,
  `tests/e2e/mcp.js`, `tests/e2e/syntheticMap.js`, `tests/helpers/syntheticImage.js`, `tests/helpers/png.js`,
  `tests/e2e/tools.spec.js`
- Modify: `package.json` (script `foundry:start: 'node scripts/e2e-foundry-server.mjs --standalone'`)
- Test: `tests/unit/png.test.js`, `tests/unit/syntheticImage.test.js`, `tests/unit/SuperviseServer.test.js` (copied
  from `W/tests/unit/SuperviseServer.test.js` with its import path changed)

**Interfaces:**
- Consumes: the tools registered by Tasks 3-5: `wiretap-markup__map_view`, `wiretap-markup__map_edit`,
  `wiretap-markup__map_commit`.
- Produces (later e2e tasks use these exactly):

```js
// tests/e2e/paths.js
export const REPO_ROOT;     // R
export const WIRETAP_ROOT;  // process.env.WIRETAP_ROOT ?? path.resolve(REPO_ROOT, '..', 'wiretap')
// tests/e2e/ports.js
export const SIDECAR_PORT = 31416; export const E2E_MCP_PORT = 31419; export const GATE_OBSERVER_PORT = 31418;
// tests/e2e/sidecar.js
// 'npx tsx tests/e2e/gateSidecar.mjs', cwd WIRETAP_ROOT
export async function startWiretapSidecar(): Promise<ChildProcess>;
export async function stopWiretapSidecar(child: ChildProcess | undefined): Promise<void>;
// tests/e2e/fixtures.js
export async function login(page, user = process.env.FOUNDRY_USER || DEFAULT_GM): Promise<void>;
// tests/e2e/worldState.js
export async function recordWorldState(page): Promise<void>;
export async function restoreWorldState(page): Promise<void>;
export async function restorePendingWorldState(): Promise<void>;
// wiretap and wiretap-markup true, reload, wait ready and identified
export async function enableModules(page): Promise<void>;
// polls <= 1000 ms
export async function setSetting(page, namespace: string, key: string, value: unknown): Promise<void>;
// tests/e2e/scenes.js
export const E2E_SCENE_PREFIX = 'Wiretap Markup E2E ';
export const E2E_MAP_SRC = 'modules/wiretap-markup/test/state/e2e-map.png';
export async function createTestScene(page, { name, background = E2E_MAP_SRC, width = 1000, height = 800,
   gridSize = 50, padding = 0.25 }): Promise<{ id: string, uuid: string, sceneX: number, sceneY: number,
   levelId: string }>;
export async function viewScene(page, id: string): Promise<void>;   // canvas-draw wait, exempt, timeout 30_000
export async function deleteRecordedScenes(page): Promise<void>;
export async function sweepPrefixedScenes(page): Promise<number>;
// tests/e2e/mcp.js
export async function connectMcp(): Promise<Client>; // http://127.0.0.1:31419/mcp
export async function callTool(client, name: string, args: object): Promise<{ isError: boolean, text: string,
   json: unknown, images: { data: string, mimeType: string }[] }>;
export function pngSize(base64: string): { width: number, height: number }; // IHDR bytes 16-23
// tests/helpers/syntheticImage.js
/** @typedef {{ width: number, height: number, data: Uint8ClampedArray }} RgbaImage */
export function blankImage(width: number, height: number, gray = 235): RgbaImage;
export function fillRect(image: RgbaImage, x: number, y: number, w: number, h: number, gray = 25): void;
export function drawThickLine(image: RgbaImage, x0, y0, x1, y1, thickness: number, gray = 25): void;
export function addNoise(image: RgbaImage, amplitude: number, seed: number): void; // deterministic LCG
export function roomsMap(): RgbaImage;
// tests/helpers/png.js
export function encodePng(image: RgbaImage): Buffer; // 8-bit RGBA, node:zlib deflateSync
// tests/e2e/syntheticMap.js
export function writeSyntheticMap(): string;          // writes test/state/e2e-map.png from roomsMap(), returns path
```

**The synthetic map** `roomsMap()` (1000 x 800, floor gray 235, ink gray 25, walls 8 px thick centred on their
lines; also the detector's unit-test map in Task 10):
- outer walls on x = 100, x = 900, y = 100, y = 700, corner to corner;
- a 12 px gap in the top wall at x 300-312 and a 120 px gap in the bottom wall at x 600-720;
- an inner wall on x = 500 from y = 100 to 700 with a 40 px gap at y 380-420;
- a diagonal wall from (560, 640) to (700, 500);
- a filled 30 x 30 square at (250, 250) (furniture).

**Harness rules:**
- `playwright.config.mjs` as Wiretap's: `testDir: './tests/e2e'`, `timeout: 60_000`, `workers: 1`,
  `fullyParallel: false`, global setup and teardown, `baseURL: 'http://localhost:30000'`, `headless: true`,
  `webServer: { command: 'node scripts/e2e-foundry-server.mjs', url: 'http://localhost:30000', reuseExistingServer:
  true, timeout: 120_000 }`.
- `scripts/e2e-foundry-server.mjs`: Wiretap's launcher without the fixture-plugin install; the data path default is
  three levels above `R` (the same Foundry user data); world `test-titan`; the log goes to
  `debug/dumps/e2e-server.log`. `scripts/lib/superviseServer.mjs` is copied unchanged apart from comments that name
  Wiretap.
- Global setup, in order: `npm run build` and `npm run check:build` in `WIRETAP_ROOT` (Wiretap's production build;
  the e2e needs no Wiretap probe), `npm run build` and `npm run check:build` in `R`, `writeSyntheticMap()`,
  `restorePendingWorldState()`, then sweep prefixed scenes from a headless browser of its own. Global teardown:
  `restorePendingWorldState()`, then the sweep; the run fails when the sweep found a scene the run did not record.
- `worldState.js` (adapted from Wiretap's `pluginFixture.js` and `gates.js`): record file
  `test/state/world-state.json` `{ pending, world, modules: { wiretap, 'wiretap-markup' }, settings: {
  'wiretap.allowedPluginModules', 'wiretap.mapChanges', 'wiretap.mapDeletes', 'wiretap-markup.windowStyle' } }`
  (each module entry the prior `core.moduleConfiguration` value or `null` when absent), overwritten, never deleted;
  restore writes back only values whose JSON differs, removes a module key that was absent, marks the record not
  pending, and ignores a record of another world.
- `scenes.js`: the e2e scene is created with valid data only: `Scene.implementation.create({ name, width, height,
  padding, grid: { type: CONST.GRID_TYPES.GRIDLESS, size: gridSize, distance: 5, units: 'ft' }, levels: [{ name:
  'Floor', background: { src } }] })`, then the test reads back `scene.initialLevel.background.src === src` (if v14
  rejects the `levels` form, read the migration lines named above and use the form Foundry documents; report which).
  Every created scene id goes to `test/state/scenes.json` before anything else can fail; `deleteRecordedScenes` deletes
  them; `sweepPrefixedScenes` deletes scenes whose name starts with the prefix, only in a world whose id starts with
  `test-`, and returns how many it found. `viewScene` calls `scene.view()` and waits for `canvas.ready &&
  canvas.scene?.id === id`.
- Each spec file: `beforeAll` starts the Wiretap sidecar, `afterAll` stops it; `beforeEach` logs in as `E2E GM 1`,
  restores any pending world state, records it, checks `game.modules.get('wiretap-markup')` exists (else fails with
  "Foundry started before wiretap-markup's module.json existed; restart Foundry once"), enables both modules, sets
  `wiretap.allowedPluginModules` to `'wiretap-markup'`, connects the MCP client once the session lists
  `wiretap-markup__map_edit` (poll at most 1,000 ms); `afterEach` closes the client, deletes recorded scenes and
  restores the world state in a `finally`.
- `png.js`: PNG signature, IHDR (8-bit, colour type 6), one IDAT of the zlib-deflated scanlines with filter byte 0,
  IEND, each chunk with its CRC-32 (algorithm per the PNG specification, ISO/IEC 15948, Annex D; cite it).

- [x] **Step 1: Write the failing unit tests**

```js
test('encodePng writes a PNG whose IHDR holds the size', () => {
   const png = encodePng(blankImage(3, 2));
   expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
   expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3, 2]);
});
test('encodePng round-trips through zlib inflate to the same pixels', ...);
test('roomsMap draws ink on each wall centre line and leaves the door gap as floor', () => {
   const map = roomsMap();
   const at = (x, y) => map.data[(y * map.width + x) * 4];
   expect([at(500, 200), at(500, 400), at(306, 100), at(660, 700), at(265, 265), at(400, 400)])
      .toEqual([25, 235, 235, 235, 25, 235]);
});
test('addNoise is deterministic for a seed', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/png.test.js tests/unit/syntheticImage.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the helpers and harness files above.
- [x] **Step 4: Write the e2e spec** `tests/e2e/tools.spec.js`:

```js
test('registers the markup tools through the hook with no registry warning', async ({ page }) => {
   // page console lines collected from before enableModules
   const names = (await client.listTools()).tools.map((tool) => tool.name);
   expect(names).toEqual(expect.arrayContaining(['wiretap-markup__map_view', 'wiretap-markup__map_edit',
      'wiretap-markup__map_commit']));
   expect(consoleLines.filter((line) => line.includes('registry warning for "wiretap-markup__'))).toEqual([]);
});
test('map_edit adds a run and map_view returns one lattice PNG of the padded scene', async ({ page }) => {
   const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'View' });
   const edit = await callTool(client, 'wiretap-markup__map_edit', { scene: scene.id,
      ops: [{ op: 'add', points: [scene.sceneX + 100, scene.sceneY + 100, scene.sceneX + 900, scene.sceneY + 100] }] });
   expect(edit.json).toEqual({ applied: 1, created: ['r1'], runs: 1, openings: 0 });
   const view = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id });
   expect(view.json).toMatchObject({ region: [scene.sceneX, scene.sceneY, 1000, 800], overlay: 'draft', shown: 1 });
   expect(view.images).toHaveLength(1);
   expect(view.images[0].mimeType).toBe('image/png');
   const size = pngSize(view.images[0].data);
   expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1280);
   const quarter = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id, area: 'nw', overlay: 'none' });
   expect(quarter.json.region).toEqual([scene.sceneX, scene.sceneY, 550, 450]);
});
test('map_view refuses a scene level with no background', async ({ page }) => {
   const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Bare', background: null });
   const view = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id });
   expect(view.isError).toBe(true);
   expect(view.text).toContain('NO_BACKGROUND');
});
```

- [x] **Step 5: Verify.** Check the shared resources are free (the command in the Global Constraints), then run
  `npx playwright test tests/e2e/tools.spec.js`. Expected: 3 passed; afterwards `test/state/world-state.json` has
  `pending: false` and no scene named with the prefix remains (the teardown sweep reports 0). Then `npm test` and
  `npm run eslint` pass, and `npm run build` followed by `npm run check:release` passes.
- [x] **Step 6: Commit** `test: e2e harness and tool e2e through Wiretap`.

### Task 7: Commit e2e

The user asked that commit replace only this module's walls by default, go through Wiretap's Map deletes permission
(Ask by default; Always deny stops and says so), ask before committing over many hand-made walls, and write close-up
windows as the owner described. This task proves those rules on the live world.

**Read first:** the harness files of Task 6 (`tests/e2e/*.js`), `W/tests/e2e/writeApproval.spec.js` (how a spec finds
and clicks the approval window's "Approve this request" button while an MCP call waits).

**Files:**
- Create: `tests/e2e/commit.spec.js`

**Interfaces:**
- Consumes: Task 6's harness exports; the tools `wiretap-markup__map_edit` and `wiretap-markup__map_commit` (Task 5).

**Rules:** every test creates its own prefixed scene and calls `viewScene` before committing (deleting placeables needs
the drawn canvas); hand-made walls are created in the test scene with `scene.createEmbeddedDocuments('Wall', ...)` and
go with it; permissions are set with `setSetting(page, 'wiretap', 'mapDeletes', ...)` and restored by the world
state record.

- [x] **Step 1: Write the e2e spec**

```js
test('commit writes flagged wall, door and close-up window walls', async ({ page }) => {
   // map_edit: add run [sx+100, sy+100, sx+900, sy+100]; opening door at x 300..340; opening window at x 500..540,
   // set style closeup, inside [sx+520, sy+150]; map_commit with mapDeletes 'allow'.
   // Expect: result.created === walls on the scene with flags['wiretap-markup'];
   //   one wall with door 1 and flags opening; two walls with c [sx+500, sy+100, sx+540, sy+100]:
   //   { move: 20, sight: 0 } and { move: 0, sight: 30, threshold.sight: 5 } whose dir is the side of the inside
   //   point; Foundry's sight test (CONFIG.Canvas.polygonBackends.sight.testCollision, useThreshold off) collides for
   //   a ray from { x: sx + 520, y: sy + 50 } (outside) to { x: sx + 520, y: sy + 150 } (inside) and not for the
   //   reverse.
});
test('a second commit replaces only its own walls and keeps a hand-made wall', ...);   // deleted === first created
test('under Ask the approval window opens and approving deletes the old walls', ...);  // click "Approve this request"
// deleteError, note, wall count = 2 sets
test('under Always deny the commit keeps both sets and names the problem', ...);
// OTHER_WALLS_ASK, then success, 21 kept
test('more than 20 hand-made walls needs userAsked, which keeps them', ...);
test('removeOtherWalls deletes the hand-made walls of the level', ...);
test('an unclassified opening blocks the commit and writes nothing', ...);             // OPENING_UNCLASSIFIED, 0 walls
```

- [x] **Step 2: Verify.** Check the shared resources are free, then run `npx playwright test tests/e2e/commit.spec.js`.
  Expected: 7 passed, no prefixed scene left, world state record `pending: false`. A failure that shows a product bug
  goes back as a fix in `src/` with a unit test that reproduces it, reported in the task report.
- [x] **Step 3: Commit** `test: e2e of map_commit wall rules and permissions`.

### Task 8: Detector, part 1: ink mask and morphology

The user asked for a cheap code-made first draft that saves the agent's context, as plain JavaScript on canvas pixels
in the GM's browser. This task delivers the first stage of that detector: which pixels are wall ink, cleaned of
speckles and small blobs. Pure functions over pixel buffers, no DOM.

**Read first:** `C:/Users/emper/.claude/corpora/map-markup/design-evidence.md` section 2 ("First draft"). You may read
the MIT source `C:/Users/emper/.claude/corpora/map-markup/src/FAW/scripts/detect-core.js` (functions `erode`,
`dilate`, `removeSmallComponents`, `applyEdgeMargin`) and adapt from it; never open `.../src/GMAP` or `.../src/HUJI`.

**Files:**
- Create: `src/detect/ink.js`, `src/detect/morphology.js`, `NOTICE.md`
- Test: `tests/unit/ink.test.js`, `tests/unit/morphology.test.js` (images from `tests/helpers/syntheticImage.js`,
  Task 6)

**Interfaces:**
- Produces (a mask is a `Uint8Array` of `width * height`, 1 = set):

```js
// src/detect/ink.js
export function luminance(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array;
export function integralImage(gray: Uint8Array, width: number, height: number): Float64Array; // (w+1) * (h+1)
export function inkMask(gray: Uint8Array, width: number, height: number,
   options: { window: number, ratio?: number, maxLuma?: number }): Uint8Array;
// src/detect/morphology.js
export function dilate(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array;
export function erode(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array;
export function closeMask(mask, width, height, radius): Uint8Array;   // dilate then erode
export function openMask(mask, width, height, radius): Uint8Array;    // erode then dilate
export function removeSmallComponents(mask, width, height, minArea: number): Uint8Array; // 8-connected
export function clearBorder(mask, width, height, margin: number): Uint8Array;
```

**Values and sources:**
- `luminance`: ITU-R BT.601 weights in integers, `(77 R + 150 G + 29 B + 128) >> 8`; a pixel with alpha below 128
  reads as 255 (transparent counts as floor).
- `inkMask`: adaptive threshold with a summed-area table (Crow 1984; Bradley and Roth 2007, "Adaptive Thresholding
  Using the Integral Image"): a pixel is ink when its luminance is at most `ratio` times the mean of the
  `window x window` box centred on it (clipped at the edges) and below `maxLuma`. Defaults `ratio 0.72`,
  `maxLuma 200` (values from the evidence file's restated measurements).
- Morphology: square structuring element of side `2r + 1`, done separably (rows then columns); pixels outside the image
  count as unset (Serra 1982, "Image Analysis and Mathematical Morphology").
- `clearBorder` unsets every pixel within `margin` of an image edge.
- - `NOTICE.md`: a heading per third-party source; for FAW, the repository
  `https://github.com/DimitroffVodka/foundry-auto-wall`, the two copyright lines and the full MIT permission text from
  `.../src/FAW/LICENSE`, and the list of files of this module that adapt FAW code (none when nothing was adapted; later
  detector tasks append). An adapted file's header comment names the FAW file and says the notice is in `NOTICE.md`.

- [x] **Step 1: Write the failing tests**

```js
test('luminance weights the channels by BT.601 and reads transparency as floor', () => {
   const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0]);
   expect([...luminance(rgba, 4, 1)]).toEqual([77, 149, 29, 255]);
});
test('integralImage sums every box', ...);
test('a 3 px dark line on a light floor is ink and the floor is not', () => {
   const image = blankImage(40, 40); fillRect(image, 0, 18, 40, 3);
   const mask = inkMask(luminance(image.data, 40, 40), 40, 40, { window: 15 });
   expect(mask[19 * 40 + 20]).toBe(1);
   expect(mask[10 * 40 + 20]).toBe(0);
});
test('a uniformly dark area is not ink', () => {
   const image = blankImage(100, 100, 40);
   expect(inkMask(luminance(image.data, 100, 100), 100, 100, { window: 25 }).every((v) => v === 0)).toBe(true);
});
test('closeMask fills a 2 px hole and openMask removes a 1 px speck', ...);
test('removeSmallComponents keeps a component at minArea and drops a smaller one', ...);
test('clearBorder unsets the margin only', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/ink.test.js tests/unit/morphology.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the files above and write `NOTICE.md`.
- [x] **Step 4:** Run `npm test` and `npm run eslint`. Expected: all pass.
- [x] **Step 5: Commit** `feat: detector ink mask and morphology`.

### Task 9: Detector, part 2: thinning and tracing

This task delivers the second stage of the draft detector the user asked for: thin the ink to one-pixel centre lines
(one wall down the middle of a thick drawn wall, never two parallel edges), trace them into polylines and simplify
them.

**Read first:** design-evidence section 2 (centreline over outline). You may read and adapt
`C:/Users/emper/.claude/corpora/map-markup/src/FAW/scripts/detect-core.js` (`thin`, `pruneSkeletonSpurs`,
`traceSkeleton`, `simplify`); never open `.../src/GMAP` or `.../src/HUJI`. Append any adapted file to `NOTICE.md`.

**Files:**
- Create: `src/detect/thin.js`, `src/detect/trace.js`
- Modify: `NOTICE.md` (only if FAW code is adapted)
- Test: `tests/unit/thin.test.js`, `tests/unit/trace.test.js`

**Interfaces:**
- Produces:

```js
export function thin(mask: Uint8Array, width: number, height: number): Uint8Array;              // src/detect/thin.js
export function pruneSpurs(skeleton: Uint8Array, width: number, height: number, maxLength: number): Uint8Array;
export function traceSkeleton(skeleton: Uint8Array, width: number, height: number): number[][]; // src/detect/trace.js
export function simplifyPolyline(points: number[], epsilon: number): number[];
```

**Sources and rules:** `thin` is Zhang and Suen 1984 ("A fast parallel algorithm for thinning digital patterns",
CACM 27(3)); `pruneSpurs` removes branches of at most `maxLength` pixels that end in a free end (repeated until none is
left); `traceSkeleton` walks 8-connected skeleton pixels from each end and junction pixel to the next end or junction,
each pixel visited once, closed loops traced from any pixel, and returns flat polylines in pixel-centre coordinates;
`simplifyPolyline` is Douglas and Peucker 1973 (Ramer 1972) with distance to the segment.

- [x] **Step 1: Write the failing tests**

```js
test('thin turns a 5 px bar into a one pixel line on its middle rows', () => {
   const mask = barMask(60, 20, { x: 5, y: 8, w: 50, h: 5 });       // test helper building a filled rectangle mask
   const skeleton = thin(mask, 60, 20);
   const rows = new Set(setPixels(skeleton, 60).map(([, y]) => y));
   expect([...rows].every((y) => y >= 9 && y <= 11)).toBe(true);
   expect(setPixels(skeleton, 60).length).toBeGreaterThanOrEqual(44);
});
test('thin keeps an L shape connected', ...);
test('pruneSpurs removes a 4 px branch and keeps the main line', ...);
test('traceSkeleton returns one polyline for a line and three for a T junction', ...);
test('traceSkeleton traces a closed square loop once', ...);
test('simplifyPolyline reduces a straight run of 100 points to its two ends and keeps a corner', () => {
   const line = Array.from({ length: 100 }, (_, i) => [i, 0]).flat();
   expect(simplifyPolyline(line, 1.5)).toEqual([0, 0, 99, 0]);
   expect(simplifyPolyline([0, 0, 50, 0, 50, 50], 1.5)).toEqual([0, 0, 50, 0, 50, 50]);
});
```

- [x] **Step 2:** Run `npx vitest run tests/unit/thin.test.js tests/unit/trace.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the files above.
- [x] **Step 4:** Run `npm test` and `npm run eslint`. Expected: all pass.
- [x] **Step 5: Commit** `feat: detector thinning and tracing`.

### Task 10: Detector, part 3: wall runs, openings and confidence

This task delivers the last stage of the draft the user asked for: long straight walls and the gaps in them as
unlabelled openings, with a confidence per run, and the whole detector pipeline. The draft does only the easy part;
the agent decides door, window, archway or gap, and a secret door is never guessed.

**Read first:** design-evidence sections 2, 3 and 5 (thresholds, gap rules, the junction confidence rule, segment
volumes). You may read and adapt `C:/Users/emper/.claude/corpora/map-markup/src/FAW/scripts/wallgen.js`
(`weldEndpoints`, `mergeCollinear`); never open `.../src/GMAP` or `.../src/HUJI`.

**Files:**
- Create: `src/detect/runs.js`, `src/detect/detect.js`
- Modify: `NOTICE.md` (only if FAW code is adapted)
- Test: `tests/unit/runs.test.js`, `tests/unit/detect.test.js`

**Interfaces:**
- Consumes: Tasks 8 and 9 functions; `roomsMap`, `blankImage`, `addNoise` (Task 6 helpers).
- Produces:

```js
/** @typedef {{ x0: number, y0: number, x1: number, y1: number }} Segment */
/** @typedef {{ points: number[], openings: { from: number, to: number }[], confidence: 'high' | 'low' }} DetectedRun */
export function polylinesToSegments(polylines: number[][], minLength: number): Segment[];
export function dropBorderSegments(segments: Segment[], width: number, height: number, margin: number): Segment[];
export function mergeCollinear(segments: Segment[], options: { angleTolDeg: number, lineTol: number, bridgeGap: number,
   openingGap: number }): { points: number[], openings: { from: number, to: number }[] }[];
export function weldEnds(runs, radius: number): typeof runs;
export function rateRuns(runs, options: { longLength: number, touchRadius: number }): DetectedRun[];
// src/detect/detect.js
export const DETECT_PARAMS; // the table below, as functions of spacePx
export function detectRuns(image: { data: Uint8ClampedArray, width: number, height: number }, spacePx: number,
   signal?: AbortSignal): { runs: DetectedRun[], stats: { inkShare: number, segments: number } };
```

**Pipeline** (`detectRuns`; `s` = `spacePx`, one grid space in working pixels; check `signal?.throwIfAborted()`
between stages):

- Stage 1, `luminance`, `inkMask`: `window = max(15, round(s))`, ratio 0.72, maxLuma 200.
- Stage 2, `clearBorder`: `margin = max(2, round(0.1 s))`.
- Stage 3, `closeMask` then `openMask`: radius 2, then radius 1.
- Stage 4, `removeSmallComponents`: `minArea = max(16, round(0.1 s²))`.
- Stage 5, `thin`, `pruneSpurs`: `maxLength = max(4, round(0.25 s))`.
- Stage 6, `traceSkeleton`, `simplifyPolyline`: epsilon 1.5.
- Stage 7, `polylinesToSegments`: each simplified edge a segment; keep length ≥ `1.5 s`.
- Stage 8, `dropBorderSegments`: drop a segment within `0.5 s` of an image edge and within 3° of parallel to it (the map
  border).
- Stage 9, `mergeCollinear`: `angleTolDeg 3`, `lineTol = max(2, 0.1 s)`; a gap below `0.45 s` is bridged; a gap of `0.45
  s` to `1.6 s` becomes an opening; a longer gap separates runs.
- Stage 10, `weldEnds`: `radius = 0.25 s`: ends within it of another run's end meet at their mean; an end within it of
  another run's segment moves onto that segment.
- Stage 11, `rateRuns`: `high` when length ≥ `6 s` or an end lies within `0.5 s` of a run at 30° or more to it; else
  `low`.

`stats.inkShare` is the share of ink pixels after stage 4 (two decimals); `stats.segments` the count after stage 8.
Runs are straight (two points); the agent joins them into bent runs when it wants.

- [x] **Step 1: Write the failing tests**

```js
test('mergeCollinear bridges a small gap, records a door-sized gap and separates a wide one', () => {
   const segments = [seg(0, 0, 200, 0), seg(210, 0, 400, 0), seg(440, 0, 600, 0), seg(700, 0, 900, 0)];
   const runs = mergeCollinear(segments, { angleTolDeg: 3, lineTol: 5, bridgeGap: 22.5, openingGap: 80 });
   expect(runs).toEqual([{ points: [0, 0, 600, 0], openings: [{ from: 400, to: 440 }] },
      { points: [700, 0, 900, 0], openings: [] }]);
});
test('weldEnds joins two corner ends and moves a T end onto the crossing wall', ...);
test('rateRuns marks a long run and a run touching a perpendicular wall high and a lone short run low', ...);
test('dropBorderSegments drops the map frame and keeps an inner wall', ...);
test('roomsMap gives seven runs and one opening at the drawn walls', () => {
   const { runs } = detectRuns(roomsMap(), 50);
   expect(runs).toHaveLength(7);
   expect(runs.flatMap((run) => run.openings)).toHaveLength(1);
   // each expected run [x0, y0, x1, y1] matches one detected run, either direction, every coordinate within 8 px:
   // top [100,100,900,100], left [100,100,100,700], right [900,100,900,700], bottom-left [100,700,600,700],
   // bottom-right [720,700,900,700], middle [500,100,500,700] with its opening from 280 to 320 (each within 8 px,
   // offsets measured from its top end), diagonal [560,640,700,500].
   // the diagonal is 'low'; top, left, right and middle are 'high'.
});
test('roomsMap with grey noise of 20 gives the same seven runs', ...);       // addNoise(map, 20, 7)
test('a blank image gives no runs', ...);
test('the furniture square gives no run', ...);                              // map with only the 30 x 30 square
test('detectRuns stops when the signal is aborted', ...);                    // AbortController aborted first: throws
```

- [x] **Step 2:** Run `npx vitest run tests/unit/runs.test.js tests/unit/detect.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the files above. If the roomsMap test cannot pass with the pipeline table's values, stop
  and report which stage loses which wall, with the stage outputs; do not tune the values to the test without saying so
  (the values come from the evidence and decide behaviour on real maps).
- [x] **Step 4:** Run `npm test` and `npm run eslint`. Expected: all pass.
- [x] **Step 5: Commit** `feat: detector wall runs, openings and confidence`.

### Task 11: map_draft

The user asked for a tool that makes a first draft to save the agent's context: it runs the detector on the scene
background, keeps the result as the working draft, writes nothing to the scene and returns a short summary with how
sure it is. This task delivers `map_draft`.

**Files:**
- Create: `src/tools/mapDraft.js`
- Modify: `src/tools/index.js` (append `mapDraftTool`), `tests/e2e/tools.spec.js` (add the draft test)
- Test: `tests/unit/mapDraft.test.js`

**Interfaces:**
- Consumes: `detectRuns`, `DetectedRun` (Task 10); `resolveTarget`, `requireBackground` (Task 3); `loadImage` (Task 4);
  `Draft`, `draftStore` (Task 2); Task 6 e2e harness.
- Produces:

```js
export const DRAFT_WORK_MAX_SIDE = 2048;
// never enlarged
export function workSize(naturalWidth: number, naturalHeight: number): { width: number, height: number };
export function toSceneRuns(runs: DetectedRun[], frame: { rect: { x, y, width, height }, workWidth: number,
   workHeight: number }): Draft; // source 'draft', ids r1.. and o1.., openings kind 'unknown', points rounded
export function summarize(draft: Draft): { runs: number, openings: number, high: number,
   low: number, sure: number }; // sure = share of total run length in 'high' runs, 2 decimals
export const mapDraftTool: MarkupTool;
export async function mapDraftHandler(args, ctx, deps = { resolve: resolveTarget, store: draftStore, loadImage });
```

**Rules and values:**
- Working size: the longest side at most 2,048 px (a cap from the evidence: the cheapest pure-JS detectors work at 2,000
  to 4,000 px), aspect kept, rounded.
- The handler: resolve the target, `requireBackground`, load the image, draw it scaled to the working size on a canvas
  of `ctx.dom.document`, `getImageData`, `spacePx = gridSize * workWidth / rect.width`, `detectRuns(image, spacePx,
  ctx.signal)`, `toSceneRuns` (x = rect.x + wx * rect.width / workWidth, y likewise; offsets scaled by the same
  factor), store under `target.key` (replacing any draft there), return `{ ...summarize(...), work: [workWidth,
  workHeight] }`.
- Definition: `name: 'map_draft'`, `version: '1.0.0'`, `requires: 'dom'`, `mutates: false`, `description: 'Draft long
  straight walls and the gaps in them from the level background; replaces the working draft. Writes nothing to the
  scene.'`, properties `scene`, `level`, `timeoutMs: { type: 'integer', minimum: 1000, maximum: 60000 }` (Wiretap's
  shared time-limit argument: a script whose schema declares it runs under the call's value instead of the 8 s
  default, and the sidecar waits that long plus 2 s), `additionalProperties: false`.

- [x] **Step 1: Write the failing tests**

```js
test('workSize caps the longest side at 2048 and never enlarges', () => {
   expect([workSize(3500, 3500), workSize(4096, 2048), workSize(1000, 800)])
      .toEqual([{ width: 2048, height: 2048 }, { width: 2048, height: 1024 }, { width: 1000, height: 800 }]);
});
test('toSceneRuns maps working pixels onto the padded scene rectangle', () => {
   const draft = toSceneRuns([{ points: [100, 50, 300, 50], openings: [{ from: 40, to: 60 }], confidence: 'high' }],
      { rect: { x: 250, y: 200, width: 2000, height: 1000 }, workWidth: 1000, workHeight: 500 });
   expect(draft.runs[0]).toEqual({ id: 'r1', kind: 'wall', points: [450, 300, 850, 300], confidence: 'high',
      openings: [{ id: 'o1', from: 80, to: 120, kind: 'unknown' }] });
   expect([draft.source, draft.nextRun, draft.nextOpening]).toEqual(['draft', 2, 2]);
});
test('summarize reports counts and the share of length in confident runs', ...);
test('map_draft refuses a level with no background before drawing', ...);   // NO_BACKGROUND
```

- [x] **Step 2:** Run `npx vitest run tests/unit/mapDraft.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement `src/tools/mapDraft.js`; append `mapDraftTool` to `MARKUP_TOOLS` (order: `map_view`,
  `map_draft`, `map_edit`, `map_commit`).
- [x] **Step 4: Add the e2e test** to `tests/e2e/tools.spec.js`:

```js
test('map_draft drafts the synthetic map at the padded scene positions', async ({ page }) => {
   const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Draft' });
   const draft = await callTool(client, 'wiretap-markup__map_draft', { scene: scene.id });
   expect(draft.json).toMatchObject({ runs: 7, openings: 1, work: [1000, 800] });
   const view = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id, area: 'ne' });
   expect(view.json.shown).toBeGreaterThan(0);
   // the middle run lies on x = sceneX + 500: a thin region over it shows it, an empty floor region shows nothing
   const middle = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id,
      region: [scene.sceneX + 490, scene.sceneY + 200, 20, 400] });
   expect(middle.json.shown).toBeGreaterThanOrEqual(1);
   const floor = await callTool(client, 'wiretap-markup__map_view', { scene: scene.id,
      region: [scene.sceneX + 700, scene.sceneY + 250, 100, 100] });
   expect(floor.json.shown).toBe(0);
});
```

- [x] **Step 5: Verify.** Run `npm test`, `npm run eslint`; check the shared resources are free, then
  `npx playwright test tests/e2e/tools.spec.js` (4 passed); then `npm run build` and `npm run check:release`.
- [x] **Step 6: Commit** `feat: map_draft runs the detector on the level background`.

### Task 12: map_check

The user asked for a check step that finds likely mistakes by id: loose wall ends, doors not set in a wall, rooms
sealed with every door open, rooms that leak with every door shut. The design also has the check step find the inside
side of a window when the agent gave none. This task delivers `map_check`.

**Files:**
- Create: `src/check/raster.js`, `src/check/checks.js`, `src/tools/mapCheck.js`
- Modify: `src/tools/index.js` (append `mapCheckTool`), `tests/e2e/tools.spec.js` (add the check test)
- Test: `tests/unit/raster.test.js`, `tests/unit/checks.test.js`

**Interfaces:**
- Consumes: `Draft`, `Run`, `Opening`, `pointAtOffset`, `projectOnPolyline`, `draftStore` (Task 2); `resolveTarget`,
  `MapTarget` (Task 3); `readWindowStyle` (Task 1).
- Produces:

```js
// src/check/raster.js
/** @typedef {{ x: number, y: number, cell: number, columns: number, rows: number, blocked: Uint8Array }} Raster */
export const MAX_CELLS = 2000000;
// cell = max(4, round(gridSize / 4)), doubled until columns * rows <= MAX_CELLS
export function createRaster(rect: { x, y, width, height }, gridSize: number): Raster;
export function blockSegment(raster: Raster, x0: number, y0: number, x1: number, y1: number): void; // Bresenham 1965
// 4-connected
export function components(raster: Raster): { labels: Int32Array, sizes: number[], touchesBorder: boolean[] };
export function cellAt(raster: Raster, x: number, y: number): number; // index or -1
// src/check/checks.js
/** @typedef {(string | number)[]} IssueRow */
export const ISSUE_ROWS_MAX = 40;
export function runChecks(draft: Draft, target: MapTarget): { issues: IssueRow[], counts: Record<string, number>,
   insideSet: number, more: boolean }; // sets inside on windows it can place
// src/tools/mapCheck.js
export const mapCheckTool: MarkupTool;
```

**The checks** (`weld = max(4, gridSize / 8)` px; rows in this order, at most 40, `more` true when rows were left out):
- `["unknown", openingId]`: an opening of kind `unknown`.
- `["loose", runId, x, y]`: a run end with no point or segment of another run within `weld` and not within `weld` of
  the scene rectangle's edge.
- `["unhosted", openingId]`: an opening with an end within `weld` of its run's end where that run end is loose (a door
  not set between two wall parts).
- `["sealed", x, y, spaces]`: block every movement-blocking piece with doors and secret doors open (wall and fence runs
  and windows block; curtains and gaps do not); each 4-connected component that does not touch the raster border, has
  an area of at least one space squared, and is not the single largest component when that one does not touch the
  border, is sealed; `x, y` is a scene point in it and `spaces` its area in spaces squared (1 decimal).
- `["leak", openingId]`: block again with every door, secret door and window shut; for each door, secret door and
  window, sample the two cells 1.5 cells away from its middle on either side, perpendicular to its run; both open and in
  one component is a leak (the room leaks around the door).
- Inside sides: for each window with no `inside`, on the doors-shut fill: when exactly one of its two sample cells lies
  in a component that does not touch the border, that cell's centre becomes `inside` and a row `["inside", openingId,
  x, y]` is added; `insideSet` counts them.
- `counts` holds the number of each row kind found, cut rows included.
- Result of the tool: `{ ...runChecks(...), windowStyle: readWindowStyle() }` (the agent reads the Default window
  style setting here); the draft with the new inside points is stored back. No draft → `DRAFT_EMPTY`.
- - Definition: `name: 'map_check'`, `version: '1.0.0'`, `requires: 'api'`, `mutates: false`, `result: { budgetBytes:
  4000 }`, `description: 'Check the draft for likely mistakes by id: unknown openings, loose ends, unhosted doors,
  sealed rooms, leaks. Sets window inside sides.'`, properties `scene`, `level`, `additionalProperties: false`.

- [x] **Step 1: Write the failing tests** (target rect `{ x: 0, y: 0, width: 1000, height: 1000 }`, gridSize 50):

```js
test('blockSegment blocks a diagonal so a 4-connected fill cannot cross it', ...);
test('createRaster doubles the cell until it fits MAX_CELLS', ...);
test('a closed room with a door has no loose end, no sealed room and no leak', () => {
   const report = runChecks(room({ door: true }), target);   // test helper: square 200..400 of four welded runs
   expect(report.issues).toEqual([]);
});
test('a corner left 30 px open gives two loose ends and a leak at the door', ...);
test('a closed box with no door inside a room is sealed', ...);              // ['sealed', x, y, 4]
test('a door at a free run end is unhosted', ...);
test('an unknown opening is listed first', ...);
test('a window on the room wall gets the inside point in the room', ...);     // ['inside', 'o2', x, y] with x,y inside
test('rows stop at 40 and more is true', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/raster.test.js tests/unit/checks.test.js`. Expected: FAIL.
- [x] **Step 3:** Implement the files above; append `mapCheckTool` to `MARKUP_TOOLS` (order: `map_view`, `map_draft`,
  `map_edit`, `map_check`, `map_commit`).
- [x] **Step 4: Add the e2e test** to `tests/e2e/tools.spec.js`: on a drafted synthetic scene, `map_check` returns a
  row `["unknown", <the draft's opening id>]` and `windowStyle: 'mixed'` (the setting is recorded and set to
  `mixed` first); after `map_edit` sets that opening to `door`, the `unknown` count is 0.
- [x] **Step 5: Verify.** Run `npm test`, `npm run eslint`; with the shared resources free, `npx playwright test` (all
  specs pass); then `npm run build` and `npm run check:release`.
- [x] **Step 6: Commit** `feat: map_check finds likely markup mistakes`.

### Task 13: The guide skill

The user asked for a skill that teaches the agent what counts as a wall, door or window and the order of work,
including the owner's window and existing-wall rules. This task writes the guide skill and registers it with Wiretap's
`registerSkill`, so it reaches agents as `wiretap-markup__markup` (files through `--add-dir` and the `read_skill` tool)
once the GM lists this module in `allowedPluginModules`.

**Read first:** `W/examples/spell-text-plugin/skills/wiretap-example-spells/SKILL.md` (form),
`C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-addon-skills/references/rules-and-texts.md`
(entry rules: frontmatter subset, sizes, what makes a skill "risky"), the spec's sections "The guide skill", "Windows",
"Existing walls", and the tool definitions in `src/tools/*.js`.

**Files:**
- Create: `skills/wiretap-markup/SKILL.md`, `skills/wiretap-markup/reference.md`
- Modify: `src/tools/register.js` (register the skill), `tests/e2e/tools.spec.js` (add the skill test)
- Test: `tests/unit/guideSkill.test.js`, `tests/unit/register.test.js` (add one case)

**Interfaces:**
- Produces: `registerMarkup` now also awaits `api.registerSkill({ moduleId: 'wiretap-markup', name: 'markup', files:
  ['skills/wiretap-markup/SKILL.md', 'skills/wiretap-markup/reference.md'] })` after the tools and returns its outcome
  as `skill`; a refusal is warned `Wiretap refused the markup skill: <reason>`.

**Required content.** `SKILL.md` (frontmatter `name: wiretap-markup` and a one-line `description` starting "Use when
the user wants walls, doors or windows marked up on a Foundry VTT scene map through Wiretap"; nothing else in the
frontmatter; body at most 120 lines), in the module's own words:
1. The tools by full name (`mcp__wiretap__wiretap-markup__map_view`, `...map_draft`, `...map_edit`, `...map_check`,
   `...map_commit`), one line each; positions are scene pixels as the view's margin labels show.
2. What is a wall: blocks sight and movement (building walls, palisades, cave and cliff faces). Not walls: furniture,
   rugs, trees, water, floor patterns, pillars, the map border. Low fences and railings block movement only (run kind
   `fence`); curtains block sight and light only (`curtain`). Trace the middle of the drawn wall; walls that meet share
   an end point.
3. Doors and windows are openings set in a wall; a gap with no door is floor (kind `gap`); a secret door is never
   guessed from the picture: only when the user says so.
4. Order of work: whole view; `map_draft` (when the user or the task does not say to trace by hand); overlay; the four
   quarters; zoom on every opening with a small `region` before deciding its kind (a model that does not zoom misses
   doors); fix by small `map_edit` ops; `map_check` until clean; back up the scene with Wiretap's `backup_documents`
   (its uuid; walls are part of the scene); `map_commit`. A weak draft (low `sure`, many low runs) can cost more to fix
   than tracing: delete it and trace.
5. Windows: clear (sight and light pass) or close-up (sight and light pass only within a distance). What the user says
   always wins; otherwise use the Default window style setting, read from `map_check`'s `windowStyle`. Under mixed, set
   `style` on each window. Rule of thumb for mixed: in an outdoor scene with a building in it, block sight looking in
   beyond 1 space for a small window and 2 for a large one, and leave it clear looking out: give the window an
   `inside` point or let `map_check` find it.
6. Existing walls: commit replaces only walls this module made before and keeps hand-made ones; remove hand-made walls
   (`removeOtherWalls: true`) only on the user's instruction; with more than 20 hand-made walls on the level, ask the
   user before committing and pass `userAsked: true`. Replacing walls is a delete under Wiretap's Map deletes
   permission: give a `reason`; under Always deny the commit keeps both sets: ask the user to change the setting and do
   not commit again until they have.
7. One level per call; the draft lives in the GM's browser until a reload; commit to keep it.
`reference.md` holds the `map_edit` op table (fields and effects as in `src/draft/model.js`), the `map_check` row kinds
and the wall fields the commit writes per kind.

- [x] **Step 1: Write the failing tests**

```js
test('the guide skill frontmatter holds only a name and a one-line description', ...);
test('the guide skill holds nothing Wiretap treats as a power', () => {
   // no "!" followed by a backtick anywhere; no line in the frontmatter holding allowed-tools or hooks;
   // no backslash in the frontmatter
});
test('the guide skill names every tool by its full MCP name and stays within 120 body lines', ...);
test('registerMarkup registers the markup skill after the tools and returns its outcome', ...);
```

- [x] **Step 2:** Run `npx vitest run tests/unit/guideSkill.test.js tests/unit/register.test.js`. Expected: FAIL.
- [x] **Step 3:** Write the two skill files and the registration.
- [x] **Step 4: Add the e2e test:** after the module is allowed, Wiretap's `read_skill` with no arguments lists
  `wiretap-markup__markup` with its description, and `read_skill { name: 'wiretap-markup__markup' }` returns text
  holding `name: wiretap-markup__markup`.
- [x] **Step 5: Verify.** Run `npm test`, `npm run eslint`; with the shared resources free, `npx playwright test` (all
  pass); `npm run build`, `npm run check:release`.
- [x] **Step 6: Commit** `feat: the markup guide skill`.

### Task 14: By-eye comparison, part 1: the run harness and the runs without the draft

The user asked that the draft be judged by eye: an agent marks up the owner's test maps with and without the draft,
the context each used is recorded, and the owner compares the results. This task prepares the run outside the
repository and does the twelve runs without the draft (the baseline). It writes no file in `R`.

**Before starting, the dispatcher confirms two things with the owner's delegated authority** (both are outside what
the user's rules allow by default; report and stop if not confirmed): (a) copying the twelve map files into the
Foundry data folder at `C:/FoundryVTT/V14/dev/foundryuserdata/Data/wiretap-markup-comparison/` (Foundry serves images
only from its data folder; the copies are recycled in Task 15); (b) writing the run driver `CMP/driver/run.mjs`, a new
script outside every repository, recycled in Task 15.

**Read first:** `R/tests/e2e/worldState.js`, `R/tests/e2e/scenes.js`, `R/tests/e2e/mcp.js`, `R/tests/e2e/fixtures.js`
(the driver reuses their logic; it imports nothing from `R` but the two packages below),
`R/skills/wiretap-markup/SKILL.md`, and `claude --help` output (check every flag named below exists; report a missing
one before running).

**Files (all outside the repositories):**
- Create: `CMP/driver/maps.json`, `CMP/driver/run.mjs`, `CMP/driver/mcp-config.json`,
  `CMP/results/<map>-<variant>-trace/{transcript.jsonl, usage.json, view.png}` (twelve folders)
- Copy: the twelve maps into `C:/FoundryVTT/V14/dev/foundryuserdata/Data/wiretap-markup-comparison/`

**The maps** (folder `E:/Tabletop/Generic Assets/Maps/Map Doctor (03_03_2024)/`; all 140 px per square, gridless):

| map | variant | file |
|---|---|---|
| catacombs | plain | `Caves & Dungeons/140dpi_church_catacombs_empty_day_gridless 920.webp` |
| catacombs | dark | `Caves & Dungeons/140dpi_church_catacombs_original_night_gridless 927.webp` |
| mine-deep | plain | `Caves & Dungeons/140dpi_abandoned_mine_deep_day_gridless 131.webp` |
| mine-deep | dark | `Caves & Dungeons/140dpi_abandoned_mine_deep_night_gridless 132.webp` |
| death-house-1 | plain | `Civic & Urban/140dpi_death_house_1_21x25_empty_gridless 1715.webp` |
| death-house-1 | dark | `Civic & Urban/140dpi_death_house_1_21x25_night_gridless 1718.webp` |
| orphanage | plain | `Suburban/140dpi_orphanage_25x20_1_empty_gridless 3694.webp` |
| orphanage | dark | `Suburban/140dpi_orphanage_25x20_1_night_gridless 3697.webp` |
| harbor-warehouse | plain | `Civic & Urban/140dpi_harbor_warehouse_18x24_empty_gridless.webp` |
| harbor-warehouse | busy | `Civic & Urban/140dpi_harbor_warehouse_18x24_moonlight_gridless.webp` |
| stables | plain | `Suburban/140dpi_stables_empty_day_gridless 4659.webp` |
| stables | dark | `Suburban/140dpi_stables_empty_night_gridless 4660.webp` |

**The driver** `run.mjs --condition trace|draft` (Node ESM; loads `@playwright/test` and
`@modelcontextprotocol/sdk` with `createRequire` anchored at `R/package.json`), in order:
1. Refuse to start unless the shared resources are free (the Global Constraints command) and `R/dist/index.js` and
   `W/dist/index.js` exist.
2. Start Foundry with `npm run foundry:start` in `R` and the real Wiretap sidecar with `npm run server:mcp` in `W`
   (Socket.IO 31416, MCP 31417); wait for both ports.
3. Launch headless Chromium, log in as `E2E GM 1`; record `core.moduleConfiguration` entries of both modules and the
   settings `wiretap.allowedPluginModules`, `wiretap.mapChanges`, `wiretap.mapDeletes`,
   `wiretap-markup.windowStyle` in `CMP/driver/world-state.json` (pending); enable both modules, set
   `allowedPluginModules` to `'wiretap-markup'`, both map permissions to `allow` (throwaway scenes; no GM is there to
   answer an Ask), `windowStyle` to `mixed`; reload; wait until Wiretap's bridge is identified. This page stays open as
   the GM endpoint for every run.
4. For each map of `maps.json`: read the image's natural size in the page; create the scene `Wiretap Markup Compare
   <map>-<variant>-<condition>` (gridless, grid size 140, distance 5 ft, padding 0.25, one level with the copied map as
   background, width and height the natural size) and view it; run
   `claude -p <prompt> --model opus --mcp-config CMP/driver/mcp-config.json --strict-mcp-config --allowedTools
   mcp__wiretap --disallowedTools Bash Edit Write NotebookEdit WebFetch WebSearch --max-turns 150 --output-format
   stream-json --verbose` with a 45-minute limit, writing stdout to `transcript.jsonl`; then call
   `wiretap-markup__map_view { scene, overlay: 'walls' }` through the driver's own MCP client and write the PNG to
   `view.png`; write `usage.json`; delete the scene in a `finally`.
5. Restore the recorded world state, close the browser, stop the sidecar and the Foundry it started.

`mcp-config.json`: `{ "mcpServers": { "wiretap": { "type": "http", "url": "http://127.0.0.1:31417/mcp" } } }`.

**The prompt** (exact; `<id>` is the scene id, the last sentence depends on the condition):
"Mark up the Foundry VTT scene <id> with walls, doors and windows using the Wiretap tools. First call
mcp__wiretap__read_skill with name wiretap-markup__markup and follow that guide, with two exceptions: this is a test
scene with no walls, so skip the backup, and nobody is available to answer questions, so decide on your own and use the
Default window style setting for windows. Commit when you are done, then reply with the single word DONE."
Condition `trace` adds: "Do not call map_draft; trace every wall yourself with map_edit." Condition `draft` adds:
"Start with map_draft and fix its draft."

**`usage.json`**: from the final `result` event of the transcript, as Claude Code reports them: `usage` (all its
token fields), `num_turns`, `total_cost_usd`, `duration_ms`, `is_error`, the final text; plus `toolCalls` (count per
tool name from the `tool_use` blocks), `timedOut` and `mapDraftCalled` (for `trace` it must be false; a `trace` run
that called it is recorded as invalid and run once more).

- [ ] **Step 1:** Get the dispatcher's confirmation of (a) and (b) above.
- [ ] **Step 2:** Check `claude --help` for every flag; write `maps.json`, `mcp-config.json` and `run.mjs`; copy the
  twelve maps (verify each copy's byte size equals the source).
- [ ] **Step 3:** Check the shared resources are free, then run `node CMP/driver/run.mjs --condition trace` (long:
  run it in the background and poll its log `CMP/driver/trace.log`).
- [ ] **Step 4: Verify.** Twelve `CMP/results/*-trace/` folders each hold a non-empty `transcript.jsonl`, a
  `usage.json` with `mapDraftCalled: false` and a `view.png`; no scene named `Wiretap Markup Compare ` remains in the
  world; `world-state.json` has `pending: false`; `git -C R status --porcelain` shows nothing new from this task.
- [ ] **Step 5:** No commit (nothing in `R` changes). Report the per-run token totals and any failed or timed-out run.

### Task 15: By-eye comparison, part 2: the runs with the draft and the side-by-side result

This task finishes the comparison the user asked for: the twelve runs with the draft, a side-by-side result per map for
the owner to judge, and the clean-up. It writes no file in `R`.

**Files (outside the repositories):**
- Create: `CMP/results/<map>-<variant>-draft/{transcript.jsonl, usage.json, view.png}`, `CMP/report.html`,
  `CMP/summary.md`
- Recycle: `C:/FoundryVTT/V14/dev/foundryuserdata/Data/wiretap-markup-comparison/`, `CMP/driver/run.mjs`

**Interfaces:**
- Consumes: Task 14's driver, `maps.json` and results.

- [ ] **Step 1:** Check the shared resources are free, then run `node CMP/driver/run.mjs --condition draft` in the
  background and poll `CMP/driver/draft.log`.
- [ ] **Step 2:** Write `CMP/report.html` (static, relative image paths): one section per map and variant with the
  `trace` view on the left and the `draft` view on the right, and under each its tokens (input, cache creation, cache
  read, output), turns, cost, duration, tool-call counts and whether it timed out. Write `CMP/summary.md` with the same
  numbers as one table plus totals per condition, labelled "as reported by Claude Code". Neither file judges quality:
  the owner judges by eye.
- [ ] **Step 3:** Recycle the Foundry data copy folder and `run.mjs` with `trash` (forward-slash paths), then check
  both are gone (`Test-Path` is false). Keep `maps.json`, `mcp-config.json`, the logs and the results.
- [ ] **Step 4: Verify.** Twenty-four result folders exist; `report.html` references 24 existing PNGs; no comparison
  scene remains in the world; the world state record is not pending; `git -C R status --porcelain` shows nothing new.
- [ ] **Step 5:** No commit. Report the path of `report.html` and the per-condition totals.

### Task 16: README, docs and the codebase skill

The project rules make documentation part of every plan. This task delivers the README (install, the tools, the skill,
the setting), the module's tracking docs and a codebase skill for this module in the Wiretap skills plugin. Wiretap's
own files are unchanged by this plan, so Wiretap's `docs/PLAN.md` is not edited.

**Read first:** every file under `R/src/`, `R/skills/`, `R/tests/e2e/` (for current state), `R/NOTICE.md`,
`CMP/summary.md` (numbers only),
`C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-plugin-api/SKILL.md` (skill form and
frontmatter).

**Files:**
- Create: `README.md`, `docs/PROGRESS.md`, `docs/TODO.md`,
  `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-markup/SKILL.md` (plus
  `references/*.md` in that folder if the SKILL.md would pass 20,000 characters)
- Modify: `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills/wiretap-codebase-core/SKILL.md` (one
  line under the subsystem map: "Add-on module wiretap-markup (separate repository, `Data/modules/wiretap-markup`):
  `wiretap:wiretap-markup`.")

**Content:**
- `README.md`: what the module does; requirements (Foundry v14, Wiretap, a GM, `wiretap-markup` listed in Wiretap's
  Allowed plugin modules setting); install (manifest URL from `module.json`, or the folder in `Data/modules`) and
  enable; the five tools with their arguments and results in one table; the guide skill (`wiretap-markup__markup`,
  through `read_skill` or the terminal's skill folder); the Default window style setting; permissions (creating walls
  never asks; deleting the old walls goes through Wiretap's Map deletes setting, Ask by default; walls carry
  `flags['wiretap-markup']`); limits (built for gridless maps; one level per call; the level background must use the
  default placement; the draft lives in the GM's browser until a reload; the draft is best on plain high-contrast maps);
  development (`npm test`, `npm run build`, `npm run check:release`, `npm run test:e2e` with Wiretap checked out at
  `../wiretap` or `WIRETAP_ROOT`, one e2e run at a time); licence and `NOTICE.md`.
- `docs/PROGRESS.md`: the M1 entry: what shipped, the test counts (unit and e2e, from a fresh run), and the comparison
  totals per condition from `CMP/summary.md` with a pointer to `CMP/report.html` outside the repository (no map names
  beyond the six layout names, no images).
- `docs/TODO.md`: deferrals only: square and hex grid support; lights (a separate module); answer keys and automatic
  scoring from owner-corrected walls; removing `map_draft` if the owner judges it does not earn its keep; any
  `TODO:` in the code.
- The codebase skill: frontmatter `name: wiretap-markup` and a description that names the files it owns
  (`src/**`, `skills/**`, `tests/**`, `scripts/**` and the config files of the `wiretap-markup` repository) and says
  when to use it; no `paths:`. Body, current state only: architecture and the public-surface rule; each tool
  (definition, arguments, result, codes); the draft model and op table; the detector pipeline table; the commit table
  and order; the check rules; the e2e harness (Wiretap sidecar, world state record, scene prefix, synthetic map); the
  rules carried from Wiretap. Measure the file after writing: under 20,000 characters.

- [x] **Step 1:** Run `npm test` and, with the shared resources free, `npx playwright test`; note the counts.
- [x] **Step 2:** Write the files above.
- [x] **Step 3: Verify.** `(Get-Item <skill path>).Length` is below 20,000; every tool name, argument and code in the
  README and the skill matches `src/tools/*.js` (search each one); `npm run eslint` passes; `npm run build` then
  `npm run check:release` passes.
- [x] **Step 4: Commit** (repository files only; the plugin files are outside it) `docs: README, progress and TODO for
  M1`.

---

## Self-review

- Spec coverage: tools 1-5 (Tasks 4, 11, 3, 12, 5); wall runs stored as runs, expanded on commit (Tasks 2, 5); windows
  clear and close-up, the setting with default mixed, one-way pairs (Tasks 1, 5, 13); existing-wall rules, the
  20-wall ask, Map deletes permission and Always deny (Tasks 5, 7, 13); commit order create-then-delete with progress
  (Task 5); the guide skill (Task 13); scene, level and coordinate rules (Task 3); run kinds wall, fence, curtain
  (Tasks 2, 4, 5); window inside side and distances (Tasks 2, 5, 12); measuring by eye on the six maps with two variants
  each and recorded context (Tasks 14, 15); toolchain copied from Wiretap (Tasks 1, 6); README, docs and skill
  (Task 16). Non-goals (lights, grids, other formats, system behaviour) have no task.
- Order: the spec's work order (baseline tools first, then draft and check, then the comparison) is kept, with
  `map_edit` moved into the baseline (an agent tracing without a draft needs it) and the skill after `map_check` (it
  describes all five tools).
- Types: `MapTarget`, `Draft`, `Run`, `Opening`, `DetectedRun`, `MarkupTool` and every function a later task consumes
  are defined in the task named in its Consumes line.


## Amendment 2026-12-03: milestone-close tasks (dispatcher, under the owner's delegated authority)

Reason: Task 16 hit its 3-round stop; the drift check (debug/dumps/m1-task16-drift-check.md) found the plan at fault:
Task 16 demanded comparison totals that only the held Tasks 14 and 15 can produce, and style minors deferred from Tasks
2 to 13 had no owning task. Changes:

- Task 16 no longer requires comparison totals in PROGRESS.md; that requirement moves to the end of Task 15. Task 16 is
  closed as delivered.
- The 120-column rule covers code and prose lines. Markdown tables and JSON string values are exempt (Wiretap's own
  `.claude/CLAUDE.md` and README carry wide tables). The README tool list goes back to the one table Task 16 asked for.
- Every entry in `docs/OPEN_BUGS.md` is fixed before M1 closes (project rule), plus the TODO item "Opening offsets scale
  by x only" (a latent bug: move it to OPEN_BUGS.md and fix it).

### Task 17: Style clean-up (wiretap:foundry-module-dev for src/, wiretap:wiretap-coder for tests/)
Make every object with more than one property and every array with more than one entry multi-line, in src/ and tests/;
rewrite the 37 `jsdoc/informative-docs` descriptions so each says something the name does not; restore the README tool
table; remove the "Style debt" section from docs/TODO.md. Done when `npm run eslint` reports 0 warnings and tests pass.

### Task 18: Bugs in map_commit and the draft model (wiretap:foundry-module-dev)
Every entry under "map_commit and the draft model" in docs/OPEN_BUGS.md, each with a failing test first.

### Task 19: Bugs in map_view and map_draft (wiretap:foundry-module-dev)
Every entry under "map_view and map_draft", plus the x-only opening scale, each with a failing test first.

### Task 20: Bugs in the detector and map_check (wiretap:foundry-module-dev)
Every entry under "Detector" and "map_check", each with a failing test first.

### Task 21: Bugs in the tests and harness (wiretap:wiretap-coder)
Every entry under "Tests and harness"; then one full e2e run of this module, alone on the machine.

Each of Tasks 18-21 moves its fixed entries to a new docs/CLOSED_BUGS.md with the cause and fix. When all are done,
docs/OPEN_BUGS.md says "None.".


## Amendment 2026-12-03 (owner answers)

The owner answered: the comparison may run (Tasks 14 and 15); the 120-column rule has no exemption for Markdown tables
or JSON strings; walls with no level count toward the 20-wall ask but are still never deleted; the e2e Foundry moves to
14.370 (the owner is copying it).

### Task 22: 120 columns everywhere in this repository (wiretap:wiretap-coder)
Every line of every tracked file in this repository is at most 120 characters, Markdown tables and JSON included. A wide
table becomes a list or a narrower table; a long JSON string in lang/en.json is shortened or split into keys the code
joins. Add a unit test that reads every tracked text file (git ls-files) and fails on a line over 120 characters.

### Task 23: no-level walls count toward the ask (wiretap:foundry-module-dev)
A wall with an empty levels set (it applies to every level) counts toward the "other walls" ask threshold of
map_commit, and is never deleted, with or without removeOtherWalls. The ask's reason text says when such walls are
counted. Failing unit test first; update the guide skill, README and the wiretap:wiretap-markup codebase skill.


## Amendment 2026-12-03 (owner answers, second set)

The line-width test keeps its package-lock.json skip. The e2e Foundry install is now 14.370 (owner copied it).

### Task 24: walls on every floor (wiretap:foundry-module-dev)
A wall counts toward the map_commit "other walls" ask when it applies to every level of the scene: an empty levels set,
or a levels set holding every level of the scene. Neither kind is ever deleted. Failing unit test first; update the
guide skill, README and the wiretap:wiretap-markup codebase skill.

### Task 25: Wiretap's own 120-column lines and the 14.370 install (wiretap:wiretap-coder, in the Wiretap repository)
In Wiretap (main branch), every line of .claude/CLAUDE.md and README.md is at most 120 characters, tables included.
Wiretap's TODO item on moving the e2e install to 14.370 is removed (done), and the README "Known limit" note on
Foundry 14.364 placeable writes is updated to say the e2e server is 14.370 and the limit applies only to Foundry
14.364 and earlier builds. The wiretap codebase skill text naming that limit is updated the same way.
