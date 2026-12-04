import { describe, it, expect, vi } from 'vitest';
import { AUTO_WALLS_TOOL, addAutoWallsTool, runAutoWallsFromButton } from '~/auto/controls.js';
import { MarkupError } from '~/errors.js';

/** @type {{ format: Function }} A fake i18n that echoes its key and data. */
const I18N = { format: (key, data) => key + JSON.stringify(data) };

describe('addAutoWallsTool', () => {
   it('adds a GM-only button tool after the existing walls tools', () => {
      /** @type {object} Scene controls holding a walls control with two tools. */
      const controls = {
         walls: {
            tools: {
               select: {},
               wall: {},
            },
         },
      };
      addAutoWallsTool(controls, {
         isGM: true,
         run: vi.fn(),
      });
      expect(controls.walls.tools[AUTO_WALLS_TOOL]).toMatchObject({
         name: 'autoWalls',
         order: 3,
         button: true,
         visible: true,
         title: 'WIRETAP_MARKUP.AutoWalls.Tool',
         icon: 'fa-solid fa-wand-magic-sparkles',
      });
   });

   it('hides the tool from a player', () => {
      /** @type {object} Scene controls holding a walls control with no tools. */
      const controls = { walls: { tools: {} } };
      addAutoWallsTool(controls, {
         isGM: false,
         run: vi.fn(),
      });
      expect(controls.walls.tools.autoWalls.visible).toBe(false);
   });

   it('the tool runs auto walls on click', () => {
      /** @type {object} Scene controls holding a walls control with no tools. */
      const controls = { walls: { tools: {} } };
      /** @type {Function} The run spy. */
      const run = vi.fn();
      addAutoWallsTool(controls, {
         isGM: true,
         run,
      });
      controls.walls.tools.autoWalls.onChange();
      expect(run).toHaveBeenCalledTimes(1);
   });
});

describe('runAutoWallsFromButton', () => {
   it('warns nothing on a placed result and on a cancel', async () => {
      /** @type {Function} The warn spy. */
      const warn = vi.fn();
      for (const result of [
         { placed: 2 },
         null,
      ]) {
         await runAutoWallsFromButton({
            autoWalls: vi.fn(async () => result),
            warn,
            i18n: I18N,
         });
      }
      expect(warn).not.toHaveBeenCalled();
   });

   it('warns with the refusal text', async () => {
      /** @type {Function} The warn spy. */
      const warn = vi.fn();
      await runAutoWallsFromButton({
         autoWalls: vi.fn(async () => {
            throw new MarkupError('NO_WALLS_FOUND', 'Nothing here.');
         }),
         warn,
         i18n: I18N,
      });
      expect(warn).toHaveBeenCalledWith('WIRETAP_MARKUP.AutoWalls.Failed{"message":"NO_WALLS_FOUND: Nothing here."}');
   });

   it('warns with the delete error when the earlier walls were kept', async () => {
      /** @type {Function} The warn spy. */
      const warn = vi.fn();
      await runAutoWallsFromButton({
         autoWalls: vi.fn(async () => ({ deleteError: 'GATE_DENIED: no' })),
         warn,
         i18n: I18N,
      });
      expect(warn).toHaveBeenCalledWith('WIRETAP_MARKUP.AutoWalls.DeleteFailed{"error":"GATE_DENIED: no"}');
   });

   it('rethrows an error that is not a refusal', async () => {
      await expect(runAutoWallsFromButton({
         autoWalls: vi.fn(async () => {
            throw new Error('boom');
         }),
         warn: vi.fn(),
         i18n: I18N,
      })).rejects.toThrow('boom');
   });
});
