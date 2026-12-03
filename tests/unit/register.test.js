import { describe, it, expect, vi, afterEach } from 'vitest';
import { registerMarkup } from '~/tools/register.js';

/** @type {object[]} Two fake tools. */
const TOOLS = [
   { definition: { name: 'one', version: '1.0.0' }, handler: () => 1 },
   { definition: { name: 'two', version: '1.0.0' }, handler: () => 2 },
];

afterEach(() => {
   vi.restoreAllMocks();
});

describe('registerMarkup', () => {
   it('registers every tool with the module id and its handler', async () => {
      /** @type {object[]} The registered inputs. */
      const seen = [];
      /** @type {object} The fake API. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => {
            seen.push(input);
            return { ok: true, name: `wiretap-markup__${input.name}` };
         },
      };
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerMarkup(api, TOOLS);
      expect(seen.map((s) => s.name)).toEqual(['one', 'two']);
      expect(seen[0]).toMatchObject({ moduleId: 'wiretap-markup', handler: TOOLS[0].handler });
      expect(result.tools).toHaveLength(2);
      expect(result.skill).toBeNull();
   });

   it('registers nothing on another api version and warns once', async () => {
      /** @type {import('vitest').MockInstance} The console spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      /** @type {import('vitest').Mock} The register spy. */
      const registerTool = vi.fn();
      await registerMarkup({ apiVersion: 2, registerTool }, TOOLS);
      expect(registerTool).not.toHaveBeenCalled();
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
            return input.name === 'one' ? { ok: false, reason: 'bad' } : { ok: true, name: input.name };
         },
      };
      await registerMarkup(api, TOOLS);
      expect(names).toEqual(['one', 'two']);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toContain('Wiretap refused one: bad');
   });
});
