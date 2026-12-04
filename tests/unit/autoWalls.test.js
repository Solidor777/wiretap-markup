import { afterEach, describe, it, expect, vi } from 'vitest';
import { AUTO_WALLS_NOTE, autoWalls, foundryDeps, runAutoWalls } from '~/auto/autoWalls.js';

/**
 * Build a wall document.
 * @param {string} id - The id the wall document gets.
 * @param {number[]} c - The wall ends.
 * @returns {object} An auto wall of level L1.
 */
function autoWall(id, c) {
   return {
      id,
      uuid: `Scene.S1.Wall.${id}`,
      c,
      levels: new Set(['L1']),
      flags: { 'wiretap-markup': { source: 'auto', run: 'r0' } },
   };
}

/**
 * Build a draft of the given number of one-segment wall runs, one door on the first.
 * @param {number} count - The run count.
 * @returns {object} A draft of wall runs.
 */
function makeDraft(count) {
   /** @type {object[]} The runs the draft holds. */
   const runs = [];
   for (let i = 0; i < count; i++) {
      runs.push({
         id: `r${i + 1}`,
         kind: 'wall',
         points: [
            0,
            i,
            100,
            i,
         ],
         openings: [],
      });
   }
   return {
      runs,
      nextRun: count + 1,
      nextOpening: 1,
      source: 'draft',
   };
}

/**
 * Build the fake dependencies.
 * @param {object} [over] - Fields that replace the defaults.
 * @param {object[]} [over.walls] - The scene's walls.
 * @param {object} [over.draft] - The draft detection finds.
 * @param {object} [over.writer] - The writer; a recording one by default.
 * @returns {{ deps: object, log: string[], writerFor: Function, calls: object[] }} The deps and what they recorded.
 */
function makeDeps(over = {}) {
   /** @type {string[]} The order of notice, paint and detect events. */
   const log = [];
   /** @type {object[]} The writer calls in order. */
   const calls = [];
   /** @type {object} The scene document the target points at. */
   const scene = {
      name: 'Test Scene',
      walls: over.walls ?? [],
      levels: [{ id: 'L1' }],
   };
   /** @type {object} The resolved scene and level handed to detection. */
   const target = {
      scene,
      level: { name: 'Ground' },
      levelId: 'L1',
      gridSize: 50,
      distance: 5,
   };
   /** @type {object} The default recording writer. */
   const recording = {
      async create(data) {
         calls.push(['create', data.length]);
      },
      async remove(walls) {
         calls.push(['remove', walls.length]);
      },
   };
   /** @type {Function} The writer factory spy. */
   const writerFor = vi.fn(() => over.writer ?? recording);
   return {
      log,
      calls,
      writerFor,
      deps: {
         isGM: true,
         resolve: vi.fn(() => target),
         detect: vi.fn(async (t, options) => {
            log.push('detect');
            return {
               draft: over.draft ?? makeDraft(2),
               region: options.region === undefined
                  ? { x: 0, y: 0, width: 1000, height: 1000 }
                  : { x: options.region[0], y: options.region[1], width: options.region[2], height: options.region[3] },
            };
         }),
         readWindowStyle: () => 'clear',
         confirm: vi.fn(async () => true),
         notice: {
            start: () => {
               log.push('start');
               return 'handle';
            },
            end: (handle) => {
               log.push(`end:${handle}`);
            },
         },
         paint: vi.fn(async () => {
            log.push('paint');
         }),
         writer: writerFor,
         document: {},
         signal: undefined,
      },
   };
}

describe('runAutoWalls', () => {
   it('refuses a non-GM with GM_ONLY before resolving anything', async () => {
      /** @type {object} The deps. */
      const { deps } = makeDeps();
      deps.isGM = false;
      await expect(runAutoWalls({}, deps)).rejects.toMatchObject({ code: 'GM_ONLY' });
      expect(deps.resolve).not.toHaveBeenCalled();
   });

   it('shows the notice around detection and ends it when detection throws', async () => {
      /** @type {object} The deps and log. */
      const { deps, log } = makeDeps();
      deps.detect = vi.fn(async () => {
         log.push('detect');
         throw new Error('boom');
      });
      await expect(runAutoWalls({}, deps)).rejects.toThrow('boom');
      expect(log).toEqual([
         'start',
         'paint',
         'detect',
         'end:handle',
      ]);
   });

   it('refuses NO_WALLS_FOUND when the detector finds no run, before the dialog', async () => {
      /** @type {object} The deps. */
      const { deps, writerFor } = makeDeps({ draft: makeDraft(0) });
      await expect(runAutoWalls({}, deps)).rejects.toMatchObject({ code: 'NO_WALLS_FOUND' });
      expect(deps.confirm).not.toHaveBeenCalled();
      expect(writerFor).not.toHaveBeenCalled();
   });

   it('asks with the scene, level and counts, then creates before it removes the earlier auto walls', async () => {
      /** @type {object} The deps and calls. */
      const { deps, calls, writerFor } = makeDeps({
         walls: [
            autoWall('a', [
               0,
               0,
               10,
               10,
            ]),
            autoWall('b', [
               0,
               0,
               10,
               10,
            ]),
         ],
      });
      /** @type {object | null} The counts the run returns. */
      const result = await runAutoWalls({}, deps);
      expect(deps.confirm).toHaveBeenCalledWith({
         sceneName: 'Test Scene',
         levelName: 'Ground',
         walls: 2,
         doors: 0,
         windows: 0,
         replaced: 2,
      }, undefined);
      expect(calls).toEqual([
         [
            'create',
            2,
         ],
         [
            'remove',
            2,
         ],
      ]);
      expect(writerFor.mock.calls[0][1]).toBe('Replace 2 auto walls on Test Scene, level Ground.');
      expect(result).toEqual({
         placed: 2,
         replaced: 2,
         doors: 0,
         windows: 0,
         gaps: 0,
      });
   });

   it('returns null and writes nothing when the GM cancels', async () => {
      /** @type {object} The deps. */
      const { deps, writerFor } = makeDeps();
      deps.confirm = vi.fn(async () => false);
      expect(await runAutoWalls({}, deps)).toBeNull();
      expect(writerFor).not.toHaveBeenCalled();
   });

   it('skips the dialog with confirm false', async () => {
      /** @type {object} The deps and calls. */
      const { deps, calls } = makeDeps();
      /** @type {object | null} The counts the run returns. */
      const result = await runAutoWalls({ confirm: false }, deps);
      expect(deps.confirm).not.toHaveBeenCalled();
      expect(result.placed).toBe(2);
      expect(calls[0]).toEqual([
         'create',
         2,
      ]);
   });

   it('writes nothing when the signal aborts while the dialog is open', async () => {
      /** @type {object} The deps. */
      const { deps, writerFor } = makeDeps();
      /** @type {AbortController} The controller that aborts the call. */
      const controller = new AbortController();
      deps.signal = controller.signal;
      deps.confirm = vi.fn(async () => {
         controller.abort();
         return true;
      });
      await expect(runAutoWalls({}, deps)).rejects.toBeDefined();
      expect(writerFor).not.toHaveBeenCalled();
   });

   it('keeps both sets and reports the delete error when the delete is refused', async () => {
      /** @type {object} The deps. */
      const { deps } = makeDeps({
         walls: [autoWall('a', [
            0,
            0,
            10,
            10,
         ])],
         writer: {
            async create() {},
            async remove() {
               throw Object.assign(new Error('denied by mapDeletes'), { code: 'GATE_DENIED' });
            },
         },
      });
      expect(await runAutoWalls({}, deps)).toEqual({
         placed: 2,
         replaced: 0,
         doors: 0,
         windows: 0,
         gaps: 0,
         deleteError: 'GATE_DENIED: denied by mapDeletes',
         note: AUTO_WALLS_NOTE,
      });
   });

   it('creates in chunks of 500 and names how far it got when a create fails', async () => {
      /** @type {number[]} The chunk sizes created. */
      const sizes = [];
      /** @type {object} The deps over 1200 runs and a writer that refuses the second chunk. */
      const { deps } = makeDeps({
         draft: makeDraft(1200),
         writer: {
            async create(data) {
               if (sizes.length === 1) {
                  throw new Error('database refused');
               }
               sizes.push(data.length);
            },
            async remove() {},
         },
      });
      await expect(runAutoWalls({ confirm: false }, deps)).rejects.toMatchObject({
         code: 'PLACE_FAILED',
         message: 'PLACE_FAILED: 500 of 1200 walls placed, then: database refused',
      });
      expect(sizes).toEqual([500]);
   });

   it('passes the region to detection and replaces only earlier auto walls inside it', async () => {
      /** @type {object} The deps and calls. */
      const { deps, calls } = makeDeps({
         walls: [
            autoWall('in', [
               10,
               10,
               50,
               50,
            ]),
            autoWall('out', [
               10,
               10,
               900,
               900,
            ]),
         ],
      });
      /** @type {object | null} The counts the run returns. */
      const result = await runAutoWalls({ region: [
         0,
         0,
         100,
         100,
      ] }, deps);
      expect(deps.detect.mock.calls[0][1].region).toEqual([
         0,
         0,
         100,
         100,
      ]);
      expect(calls[1]).toEqual([
         'remove',
         1,
      ]);
      expect(result.replaced).toBe(1);
   });
});

describe('foundryDeps', () => {
   afterEach(() => {
      vi.unstubAllGlobals();
   });

   it('reads the GM flag and wires the working notice to Foundry notifications', () => {
      /** @type {object} The notifications fake. */
      const notifications = {
         info: vi.fn(() => 'notice'),
         remove: vi.fn(),
      };
      vi.stubGlobal('game', {
         user: { isGM: true },
         i18n: { localize: (key) => key },
      });
      vi.stubGlobal('ui', { notifications });
      /** @type {object} The dependencies. */
      const deps = foundryDeps();
      expect(deps.isGM).toBe(true);
      expect(deps.notice.start()).toBe('notice');
      expect(notifications.info).toHaveBeenCalledWith('WIRETAP_MARKUP.AutoWalls.Working', { permanent: true });
      deps.notice.end('notice');
      expect(notifications.remove).toHaveBeenCalledWith('notice');
      expect(deps.signal).toBeUndefined();
   });

   it('paints after one animation frame and one macrotask', async () => {
      /** @type {string[]} The order of events. */
      const order = [];
      vi.stubGlobal('game', { user: { isGM: true } });
      vi.stubGlobal('requestAnimationFrame', (callback) => {
         order.push('frame');
         callback();
      });
      /** @type {Promise<void>} The pending paint. */
      const painted = foundryDeps().paint().then(() => order.push('painted'));
      order.push('sync');
      await painted;
      expect(order).toEqual([
         'frame',
         'sync',
         'painted',
      ]);
   });

   it('builds a writer over the target scene', async () => {
      vi.stubGlobal('game', { user: { isGM: true } });
      /** @type {object} The scene fake. */
      const scene = { createEmbeddedDocuments: vi.fn(async () => []) };
      await foundryDeps().writer({ scene }).create([{ c: [] }]);
      expect(scene.createEmbeddedDocuments).toHaveBeenCalledWith('Wall', [{ c: [] }]);
   });
});

describe('autoWalls', () => {
   afterEach(() => {
      vi.unstubAllGlobals();
   });

   it('runs the run with the Foundry dependencies and refuses a player', async () => {
      vi.stubGlobal('game', { user: { isGM: false } });
      await expect(autoWalls()).rejects.toMatchObject({ code: 'GM_ONLY' });
   });
});
