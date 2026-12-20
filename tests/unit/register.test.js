import { describe, it, expect, vi, afterEach } from 'vitest';
import { MARKUP_TOOLS } from '~/tools/index.js';
import { registerMarkup } from '~/tools/register.js';

/** @type {object} The skill input the module registers. */
const SKILL_INPUT = {
   moduleId: 'wiretap-markup',
   name: 'markup',
   files: [
      'skills/wiretap-markup/SKILL.md',
      'skills/wiretap-markup/reference.md',
   ],
};

/** @type {object[]} Two fake tools. */
const TOOLS = [
   {
      definition: {
         name: 'one',
         version: '1.0.0',
      },
      handler: () => 1,
   },
   {
      definition: {
         name: 'two',
         version: '1.0.0',
      },
      handler: () => 2,
   },
];

afterEach(() => {
   vi.restoreAllMocks();
});

describe('registerMarkup', () => {
   it('every shipped tool carries its handler function', () => {
      for (const tool of MARKUP_TOOLS) {
         expect(typeof tool.handler).toBe('function');
      }
   });

   it('registers every tool with the module id and its handler', async () => {
      /** @type {object[]} The registered inputs. */
      const seen = [];
      /** @type {object} The fake API. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => {
            seen.push(input);
            return {
               ok: true,
               name: `wiretap-markup__${input.name}`,
            };
         },
         registerSkill: async () => ({
            ok: true,
            name: 'wiretap-markup__markup',
         }),
      };
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerMarkup(api, TOOLS);
      expect(seen.map((s) => s.name)).toEqual([
         'one',
         'two',
      ]);
      expect(seen[0]).toMatchObject({
         moduleId: 'wiretap-markup',
         handler: TOOLS[0].handler,
      });
      expect(result.tools).toHaveLength(2);
      expect(result.skill).toEqual({
         ok: true,
         name: 'wiretap-markup__markup',
      });
   });

   it('registers the markup skill after the tools and returns its outcome', async () => {
      /** @type {string[]} The calls in order. */
      const calls = [];
      /** @type {object[]} The skill inputs seen. */
      const skills = [];
      /** @type {object} The fake API. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => {
            calls.push(input.name);
            return {
               ok: true,
               name: input.name,
            };
         },
         registerSkill: async (input) => {
            calls.push('skill');
            skills.push(input);
            return {
               ok: true,
               name: 'wiretap-markup__markup',
            };
         },
      };
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerMarkup(api, TOOLS);
      expect(calls).toEqual([
         'one',
         'two',
         'skill',
      ]);
      expect(skills).toEqual([SKILL_INPUT]);
      expect(result.skill).toEqual({
         ok: true,
         name: 'wiretap-markup__markup',
      });
   });

   it('warns about a refused skill with the reason', async () => {
      /** @type {import('vitest').MockInstance} The console spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      /** @type {object} The fake API refusing the skill. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => ({
            ok: true,
            name: input.name,
         }),
         registerSkill: async () => ({
            ok: false,
            reason: 'bad file',
         }),
      };
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerMarkup(api, TOOLS);
      expect(result.skill).toEqual({
         ok: false,
         reason: 'bad file',
      });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toContain('Wiretap refused the markup skill: bad file');
   });

   it('registers nothing on another api version and warns once', async () => {
      /** @type {import('vitest').MockInstance} The console spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      /** @type {import('vitest').Mock} The register spy. */
      const registerTool = vi.fn();
      /** @type {import('vitest').Mock} The skill spy. */
      const registerSkill = vi.fn();
      await registerMarkup({
         apiVersion: 2,
         registerTool,
         registerSkill,
      }, TOOLS);
      expect(registerTool).not.toHaveBeenCalled();
      expect(registerSkill).not.toHaveBeenCalled();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toContain('Wiretap plugin API version 2 is not supported');
   });

   it('warns about a refused tool and still registers the others', async () => {
      /** @type {import('vitest').MockInstance} The console spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      /** @type {string[]} The names offered. */
      const names = [];
      /** @type {object} The fake API refusing the first tool. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => {
            names.push(input.name);
            return input.name === 'one' ? {
               ok: false,
               reason: 'bad',
            } : {
               ok: true,
               name: input.name,
            };
         },
         registerSkill: async () => ({
            ok: true,
            name: 'wiretap-markup__markup',
         }),
      };
      await registerMarkup(api, TOOLS);
      expect(names).toEqual([
         'one',
         'two',
      ]);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toContain('Wiretap refused one: bad');
   });
});
