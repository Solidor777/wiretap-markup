import { describe, it, expect, vi } from 'vitest';
import { AUTO_WALLS_DIALOG_CLASS, autoWallsDialogContent, confirmAutoWalls } from '~/auto/dialog.js';

/** @type {{ format: Function, localize: Function }} A fake i18n that echoes its key and data. */
const I18N = {
   format: (key, data) => key + JSON.stringify(data),
   localize: (key) => key,
};

/** @type {{ sceneName: string, levelName: string, walls: number, replaced: number }} A run's summary. */
const SUMMARY = {
   sceneName: 'Keep',
   levelName: 'Floor',
   walls: 12,
   replaced: 3,
};

/**
 * Build a fake DialogV2 whose confirm resolves to the given value and records its config.
 * @param {boolean | null} answer - What the dialog resolves to.
 * @returns {{ confirm: Function, config: () => object }} The fake and a reader of the config it received.
 */
function makeDialogV2(answer) {
   /** @type {object | undefined} The config of the last call. */
   let received;
   return {
      confirm: vi.fn(async (config) => {
         received = config;
         return answer;
      }),
      config: () => received,
   };
}

describe('autoWallsDialogContent', () => {
   it('lists target, counts, replaced, others and rough start in five paragraphs, names escaped', () => {
      /** @type {string} The content. */
      const html = autoWallsDialogContent({
         sceneName: '<b>Keep</b>',
         levelName: 'Floor',
         walls: 12,
         replaced: 3,
      }, I18N, (text) => text.replaceAll('<', '&lt;'));
      expect(html.match(/<p>/g)).toHaveLength(5);
      expect(html).toContain('&lt;b>Keep');
      expect(html.indexOf('AutoWalls.Target')).toBeLessThan(html.indexOf('AutoWalls.Place'));
      expect(html.indexOf('AutoWalls.Place')).toBeLessThan(html.indexOf('AutoWalls.Replace'));
      expect(html.indexOf('AutoWalls.Replace')).toBeLessThan(html.indexOf('AutoWalls.Others'));
      expect(html.indexOf('AutoWalls.Others')).toBeLessThan(html.indexOf('AutoWalls.Rough'));
   });

   it('gives the Place line the wall count only, with no door or window count', () => {
      /** @type {{ format: Function, localize: Function }} A localizer that records each format call. */
      const i18n = {
         format: vi.fn(I18N.format),
         localize: I18N.localize,
      };
      autoWallsDialogContent(SUMMARY, i18n, (text) => text);
      /** @type {object | undefined} The data the Place line was formatted with. */
      const data = i18n.format.mock.calls.find((call) => call[0] === 'WIRETAP_MARKUP.AutoWalls.Place')?.[1];
      expect(Object.keys(data)).toEqual(['walls']);
      expect(data.walls).toBe(12);
   });
});

describe('confirmAutoWalls', () => {
   it('passes the title, class, auto width and the two labels and maps yes to true', async () => {
      /** @type {object} The fake dialog. */
      const DialogV2 = makeDialogV2(true);
      expect(await confirmAutoWalls(SUMMARY, undefined, {
         DialogV2,
         i18n: I18N,
         escape: (text) => text,
      })).toBe(true);
      expect(DialogV2.config()).toMatchObject({
         window: { title: 'WIRETAP_MARKUP.AutoWalls.Title' },
         classes: [AUTO_WALLS_DIALOG_CLASS],
         position: { width: 'auto' },
         yes: { label: 'WIRETAP_MARKUP.AutoWalls.Confirm', icon: 'fa-solid fa-check' },
         no: { label: 'WIRETAP_MARKUP.AutoWalls.Cancel', icon: 'fa-solid fa-xmark' },
         rejectClose: false,
      });
      expect(DialogV2.config().content).toContain('AutoWalls.Target');
   });

   it('maps Cancel (false) and a closed window (null) to false', async () => {
      for (const answer of [
         false,
         null,
      ]) {
         expect(await confirmAutoWalls(SUMMARY, undefined, {
            DialogV2: makeDialogV2(answer),
            i18n: I18N,
            escape: (text) => text,
         })).toBe(false);
      }
   });

   it('closes the dialog when the signal aborts', async () => {
      /** @type {AbortController} The controller that aborts the call. */
      const controller = new AbortController();
      /** @type {object} The fake dialog. */
      const DialogV2 = makeDialogV2(false);
      /** @type {{ close: Function }} The dialog instance handed to render. */
      const dialog = { close: vi.fn() };
      await confirmAutoWalls(SUMMARY, controller.signal, {
         DialogV2,
         i18n: I18N,
         escape: (text) => text,
      });
      DialogV2.config().render({}, dialog);
      expect(dialog.close).not.toHaveBeenCalled();
      controller.abort();
      expect(dialog.close).toHaveBeenCalledTimes(1);
   });

   it('returns false without a dialog for an aborted signal', async () => {
      /** @type {object} The fake dialog. */
      const DialogV2 = makeDialogV2(true);
      /** @type {AbortController} The controller of an already aborted signal. */
      const controller = new AbortController();
      controller.abort();
      expect(await confirmAutoWalls(SUMMARY, controller.signal, {
         DialogV2,
         i18n: I18N,
         escape: (text) => text,
      })).toBe(false);
      expect(DialogV2.confirm).not.toHaveBeenCalled();
   });
});
