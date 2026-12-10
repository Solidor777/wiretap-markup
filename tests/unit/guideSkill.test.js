import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { OPENING_KINDS_BY_RUN } from '~/draft/model.js';
import { MARKUP_TOOLS } from '~/tools/index.js';

/** @type {string} The guide skill file, as text. */
const SKILL = readFileSync(new URL('../../skills/wiretap-markup/SKILL.md', import.meta.url), 'utf8');
/** @type {number} Wiretap's default result cap in UTF-8 bytes (`RESULT_HARD_CAP_DEFAULT_BYTES`). */
const RESULT_CAP_BYTES = 8000;
/** @type {string} The guide skill's reference file, as text. */
const REFERENCE = readFileSync(new URL('../../skills/wiretap-markup/reference.md', import.meta.url), 'utf8');
/** @type {string[]} The lines of SKILL.md. */
const LINES = SKILL.split(/\r?\n/);
/** @type {number} The index of the closing frontmatter fence. */
const FENCE_END = LINES.indexOf('---', 1);
/** @type {string[]} The frontmatter lines between the fences. */
const FRONT = LINES.slice(1, FENCE_END);
/** @type {string[]} The body lines after the closing fence. */
const BODY = LINES.slice(FENCE_END + 1);
/** @type {string[]} The edit operations of map_edit. */
const OPS = [
   'add',
   'delete',
   'move',
   'insert',
   'split',
   'join',
   'set',
   'opening',
   'link',
];
/** @type {string[]} The check row kinds of map_check. */
const ROW_KINDS = [
   'unknown',
   'loose',
   'unhosted',
   'sealed',
   'leak',
   'inside',
   'link-levels',
   'link-wall',
   'shared',
];

describe('the guide skill', () => {
   it('has frontmatter that holds only a name and a one-line description', () => {
      expect(LINES[0]).toBe('---');
      expect(FRONT).toHaveLength(2);
      expect(FRONT[0]).toBe('name: wiretap-markup');
      expect(FRONT[1]).toMatch(
         /^description: Use when the user wants walls, doors or windows marked up on a Foundry VTT scene map through /,
      );
   });

   it('fits within Wiretap\'s default result cap, so read_skill returns its text', () => {
      // read_skill returns a handle instead of the text when the skill is over `RESULT_HARD_CAP_DEFAULT_BYTES` of
      // Wiretap's `shared/budgets.js` (line 130).
      expect(Buffer.byteLength(SKILL, 'utf8')).toBeLessThanOrEqual(RESULT_CAP_BYTES);
   });

   it('holds nothing Wiretap treats as a power', () => {
      expect(SKILL).not.toMatch(/!`/);
      expect(LINES.some((line) => /^\s*(`{3,}|~{3,})\s*!/.test(line))).toBe(false);
      expect(FRONT.some((line) => /allowed-tools|hooks/.test(line))).toBe(false);
      expect(FRONT.some((line) => line.includes('\\'))).toBe(false);
   });

   it('names every tool by its full MCP name and stays within 120 body lines', () => {
      for (const tool of MARKUP_TOOLS) {
         expect(SKILL).toContain(`mcp__wiretap__wiretap-markup__${tool.definition.name}`);
      }
      expect(BODY.length).toBeLessThanOrEqual(120);
   });

   it('names every edit op, run kind, opening kind and window style', () => {
      for (const op of OPS) {
         expect(SKILL).toContain(`\`${op}\``);
      }
      for (const kind of Object.keys(OPENING_KINDS_BY_RUN)) {
         expect(SKILL).toContain(`\`${kind}\``);
      }
      for (const kind of new Set(Object.values(OPENING_KINDS_BY_RUN).flat())) {
         expect(SKILL).toContain(`\`${kind}\``);
      }
      for (const style of [
         'clear',
         'closeup',
         'mixed',
      ]) {
         expect(SKILL).toContain(`\`${style}\``);
      }
   });

   it('states the window and existing-wall rules', () => {
      for (const text of [
         'windowStyle',
         'inside',
         'removeOtherWalls: true',
         'userAsked: true',
         'backup_documents',
         'reason',
      ]) {
         expect(SKILL).toContain(text);
      }
   });

   it('has a reference that lists every op and every check row kind', () => {
      for (const op of OPS) {
         expect(REFERENCE).toContain(`\`${op}\``);
      }
      for (const kind of ROW_KINDS) {
         expect(REFERENCE).toContain(`["${kind}"`);
      }
      expect(REFERENCE).toContain("flags['wiretap-markup']");
   });
});

describe('the guide skill, auto walls', () => {
   it('makes tracing the workflow and offers auto walls only on the user\'s request', () => {
      expect(SKILL).not.toContain('map_draft');
      expect(SKILL).toContain('mcp__wiretap__wiretap-markup__map_auto_walls');
      expect(SKILL).toMatch(/Only when the user asks for auto walls/);
      expect(SKILL).toMatch(/Never the start of your own markup/);
      expect(SKILL).toContain('timeoutMs: 300000');
      expect(SKILL).toMatch(/auto walls count as hand-made walls/);
   });
});

describe('the guide skill, several levels', () => {
   it('names the link kinds, the levels field and the merge tolerance setting', () => {
      for (const text of [
         '`stairs`',
         '`ladder`',
         '`levels`',
         '["all"]',
         'Merge tolerance',
      ]) {
         expect(SKILL).toContain(text);
      }
   });

   it('gives the order of work across levels', () => {
      /** @type {number} Where the several-levels section starts in SKILL.md, or -1. */
      const start = SKILL.indexOf('## Several levels');
      expect(start).toBeGreaterThan(-1);
      /** @type {number} Where the next section starts, or -1 when the section runs to the end. */
      const next = SKILL.indexOf('\n## ', start + 1);
      /** @type {string} The several-levels section. */
      const section = SKILL.slice(start, next === -1 ? SKILL.length : next);
      /** @type {number} Where the step before the current one was found in the section. */
      let after = -1;
      for (const step of [
         'map_edit',
         'map_check',
         '`shared`',
         '`link`',
         'map_commit',
      ]) {
         /** @type {number} Where this step is first found after the one before. */
         const at = section.indexOf(step, after + 1);
         expect(at, step).toBeGreaterThan(after);
         after = at;
      }
   });

   it('states the home-level rule and the change-level regions', () => {
      expect(SKILL).toMatch(/home level/);
      for (const text of [
         'changeLevel',
         '`walk`',
         '`climb`',
      ]) {
         expect(REFERENCE).toContain(text);
      }
   });
});
