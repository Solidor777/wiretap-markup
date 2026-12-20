import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { OPENING_KINDS_BY_RUN } from '~/draft/model.js';
import { MARKUP_TOOLS } from '~/tools/index.js';
import { registerMarkup } from '~/tools/register.js';
import { SUPPORTED_API_VERSION } from '~/constants.js';

/** @type {string} The guide skill file, as text. */
const SKILL = readFileSync(new URL('../../skills/wiretap-markup/SKILL.md', import.meta.url), 'utf8');
/** @type {number} Wiretap's default result cap in UTF-8 bytes (`RESULT_HARD_CAP_DEFAULT_BYTES`). */
const RESULT_CAP_BYTES = 8000;
/** @type {{ moduleId: string, name: string, files: string[] }} The skill entry the module hands Wiretap's API. */
const ENTRY = await captureSkillEntry();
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

/**
 * Run the module's registration against a stand-in plugin API and return the skill entry it passes to
 * `registerSkill`, so the size check covers exactly the files Wiretap reads and `read_skill` can serve.
 * @returns {Promise<{ moduleId: string, name: string, files: string[] }>} The registered skill entry.
 */
async function captureSkillEntry() {
   /** @type {{ moduleId: string, name: string, files: string[] } | undefined} The entry once registered. */
   let entry;
   await registerMarkup({
      apiVersion: SUPPORTED_API_VERSION,
      registerTool: () => ({ ok: true }),
      registerSkill: async (skill) => {
         entry = skill;
         return { ok: true };
      },
   });
   return entry;
}

/**
 * Build the text `read_skill` returns for one skill file. Wiretap's client fetches the file as the Foundry server
 * serves it, so the text keeps the bytes on disk, line endings included (`src/bridge/skillFiles.js`,
 * `fetchModuleText`: `response.text()`); the sidecar rewrites the SKILL.md `name:` line to the registered name
 * `<module id>__<name>` and keeps every line ending (`shared/skills.js`, `rewriteSkillName`); `read_skill` returns
 * the stored text as one text item (`server/skillTool.ts`, `textResult(found.text)`), and the result enforcer
 * measures the UTF-8 bytes of the text items against the cap (`server/resultBudget.ts`, `enforce`).
 * @param {string} path - The file's path relative to the module folder.
 * @returns {string} The text `read_skill` returns for it.
 */
function servedText(path) {
   /** @type {string} The file's text as on disk. */
   const text = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
   if (!path.endsWith('/SKILL.md')) {
      return text;
   }
   return text.replace(/^name:.*$/m, `name: ${ENTRY.moduleId}__${ENTRY.name}`);
}

describe('the guide skill', () => {
   it('has frontmatter that holds only a name and a one-line description', () => {
      expect(LINES[0]).toBe('---');
      expect(FRONT).toHaveLength(2);
      expect(FRONT[0]).toBe('name: wiretap-markup');
      expect(FRONT[1]).toMatch(
         /^description: Use when the user wants walls, doors or windows marked up on a Foundry VTT scene map through /,
      );
   });

   it.each(ENTRY.files)('has %s within Wiretap\'s default result cap, so read_skill returns its text', (path) => {
      // read_skill returns a handle instead of the text when the file is over `RESULT_HARD_CAP_DEFAULT_BYTES` of
      // Wiretap's `shared/budgets.js` (line 130).
      expect(Buffer.byteLength(servedText(path), 'utf8')).toBeLessThanOrEqual(RESULT_CAP_BYTES);
   });

   it('holds no carriage return in either guide file', () => {
      expect(SKILL.includes('\r')).toBe(false);
      expect(REFERENCE.includes('\r')).toBe(false);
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
