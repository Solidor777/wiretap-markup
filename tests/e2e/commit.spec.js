import { test, expect } from '@playwright/test';
import { login } from './fixtures.js';
import { callTool, connectMcp } from './mcp.js';
import { startWiretapSidecar, stopWiretapSidecar } from './sidecar.js';
import { deleteRecordedScenes } from './scenes.js';
import { OTHER_WALLS_ASK_LIMIT } from '../../src/constants.js';
import { createHandMadeWalls, readWalls, setMapDeletes, viewedScene } from './walls.js';
import {
   enableModules,
   recordWorldState,
   restoreWorldState,
   setSetting,
   useAgentEndpoint,
   useHumanEndpoint,
} from './worldState.js';

/** @type {number} The longest wait inside an already-loaded page or on the loopback sidecar, in milliseconds. */
const POLL_MS = 1000;

/** @type {string} The selector of Wiretap's approval window root element. */
const APPROVAL_WINDOW = '.wiretap-write-approval';

/** @type {string} The selector of the approval window's "Approve this request" button, the first of three. */
const APPROVE_THIS_REQUEST = APPROVAL_WINDOW + ' .wiretap-approval__buttons button:nth-child(1)';

/** @type {string} The selector of the approval window's "Approve for this turn" button, the second of three. */
const APPROVE_FOR_TURN = APPROVAL_WINDOW + ' .wiretap-approval__buttons button:nth-child(2)';

/** @type {string} The selector of the approval window's "Deny" button, the third of three. */
const DENY = APPROVAL_WINDOW + ' .wiretap-approval__buttons button:nth-child(3)';

/** @type {import('node:child_process').ChildProcess | undefined} Wiretap's e2e sidecar of this spec file. */
let sidecar;
test.beforeAll(async () => {
   sidecar = await startWiretapSidecar();
});
test.afterAll(async () => {
   await stopWiretapSidecar(sidecar);
});

/** @type {import('@modelcontextprotocol/sdk/client/index.js').Client | undefined} The running test's MCP client. */
let client;

/** @type {string | null} The scene the GM page viewed before the running test; null when none. */
let viewedBefore = null;

/** @typedef {import('./walls.js').TestScene} TestScene */

/**
 * Add one run along the top of the scene (the first run of the draft, id `r1`), with optional openings, and
 * optionally a second run 100 px below it.
 * @param {TestScene} scene - The test scene.
 * @param {object[]} [openings] - The opening ops after the run, each without an id.
 * @param {boolean} [secondRun] - Whether the draft also gets a second run 100 px below the first.
 * @returns {Promise<void>} Resolves once the draft holds the runs and the openings.
 */
async function draftRun(scene, openings = [], secondRun = false) {
   /** @type {Awaited<ReturnType<typeof callTool>>} The edit result. */
   const edit = await callTool(client, 'wiretap-markup__map_edit', {
      scene: scene.id,
      ops: [
         {
            op: 'add',
            points: [
               scene.sceneX + 100,
               scene.sceneY + 100,
               scene.sceneX + 900,
               scene.sceneY + 100,
            ],
         },
         ...openings.map((opening) => ({
            op: 'opening',
            id: 'r1',
            ...opening,
         })),
         ...(secondRun ? [secondRunOp(scene)] : []),
      ],
   });
   expect(edit.isError, edit.text).toBe(false);
}

/**
 * Build the `add` op of a run 100 px below the run `draftRun` adds first.
 * @param {TestScene} scene - The test scene.
 * @returns {{ op: string, points: number[] }} The add op.
 */
function secondRunOp(scene) {
   return {
      op: 'add',
      points: [
         scene.sceneX + 100,
         scene.sceneY + 200,
         scene.sceneX + 900,
         scene.sceneY + 200,
      ],
   };
}

/**
 * Deny the approval window when one is open and wait for the pending call to end. A failure here is swallowed: the
 * test's own error is the reported failure, so a failing clean-up is not allowed to replace it.
 * @param {import('@playwright/test').Page} page - The GM page.
 * @param {Promise<unknown>} pending - The tool call waiting on the window.
 * @returns {Promise<void>} Resolves once the window is answered or gone and the call has ended.
 */
async function denyOpenWindow(page, pending) {
   try {
      if ((await page.locator(APPROVAL_WINDOW).count()) > 0) {
         await page.locator(DENY).click({ timeout: POLL_MS });
      }
      await pending.catch(() => undefined);
   } catch {
      // The window is already gone or the page is closed; there is nothing left to answer.
   }
}

/**
 * Wait until a pending tool call settles or the approval window opens, whichever comes first. Each look at the page
 * is a single count, so no wait inside the page is longer than one poll step.
 * @param {import('@playwright/test').Page} page - The GM page.
 * @param {Promise<Awaited<ReturnType<typeof callTool>>>} pending - The pending tool call.
 * @returns {Promise<{ result?: Awaited<ReturnType<typeof callTool>>, windowOpened: boolean }>} The call's result, or
 * `windowOpened` true when the approval window opened before the call settled.
 */
async function settleOrWindow(page, pending) {
   /** @type {{ result?: Awaited<ReturnType<typeof callTool>> } | undefined} The settled call, once it has settled. */
   let settled;
   /** @type {Promise<void>} Resolves when the call settles; a rejection is rethrown by the final await of pending. */
   const done = pending.then(
      (result) => {
         settled = { result };
      },
      () => {
         settled = {};
      },
   );
   while (settled === undefined) {
      if ((await page.locator(APPROVAL_WINDOW).count()) > 0) {
         return { windowOpened: true };
      }
      await Promise.race([
         done,
         page.waitForTimeout(50),
      ]);
   }
   return {
      result: await pending,
      windowOpened: false,
   };
}

test.describe('wiretap-markup map_commit', () => {
   test.beforeEach(async ({ page }) => {
      await login(page);
      // A run that died mid-test left its prior values recorded; put them back first.
      await restoreWorldState(page);
      await recordWorldState(page);
      expect(
         await page.evaluate(() => game.modules.get('wiretap-markup') !== undefined),
         "Foundry started before wiretap-markup's module.json existed; restart Foundry once",
      ).toBe(true);
      await enableModules(page);
      await setSetting(page, 'wiretap', 'allowedPluginModules', 'wiretap-markup');
      await useAgentEndpoint(page);
      await setMapDeletes(page, 'allow');
      viewedBefore = await page.evaluate(() => game.scenes.viewed?.id ?? null);
      client = await connectMcp();
      await expect
         .poll(async () => (await client.listTools()).tools.map((tool) => tool.name), { timeout: POLL_MS })
         .toContain('wiretap-markup__map_commit');
   });

   test.afterEach(async ({ page }) => {
      // Each step runs even when an earlier one throws, so the shared world never keeps prefixed scenes.
      try {
         await client?.close();
      } finally {
         client = undefined;
         try {
            // The render loop may have been stopped by a test; the canvas then returns to the scene viewed before.
            await page.evaluate(
               (before) => {
                  canvas.app?.ticker.start();
                  return before === null ? game.scenes.viewed?.unview() : game.scenes.get(before)?.view();
               },
               viewedBefore,
            );
         } finally {
            try {
               await deleteRecordedScenes(page);
            } finally {
               await restoreWorldState(page);
            }
         }
      }
   });

   test('commit writes flagged wall, door and close-up window walls', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Commit');
      await draftRun(scene, [
         {
            points: [
               scene.sceneX + 300,
               scene.sceneY + 100,
               scene.sceneX + 340,
               scene.sceneY + 100,
            ],
            kind: 'door',
         },
         {
            points: [
               scene.sceneX + 500,
               scene.sceneY + 100,
               scene.sceneX + 540,
               scene.sceneY + 100,
            ],
            kind: 'window',
            style: 'closeup',
            inside: [
               scene.sceneX + 520,
               scene.sceneY + 150,
            ],
         },
      ]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit result. */
      const commit = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(commit.isError, commit.text).toBe(false);
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls the commit wrote. */
      const walls = await readWalls(page, scene.id);
      expect(commit.json.created).toBe(walls.length);
      expect(commit.json.deleted).toBe(0);
      expect(walls.every((wall) => wall.flag?.run === 'r1' && wall.flag?.home === scene.levelId)).toBe(true);

      /** @type {typeof walls} The door walls. */
      const doors = walls.filter((wall) => wall.door === 1);
      expect(doors).toHaveLength(1);
      expect(doors[0].flag).toEqual({
         home: scene.levelId,
         run: 'r1',
         opening: 'o1',
      });

      /** @type {number[]} The window span as wall coordinates. */
      const span = [
         scene.sceneX + 500,
         scene.sceneY + 100,
         scene.sceneX + 540,
         scene.sceneY + 100,
      ];
      /** @type {typeof walls} The two walls that share the window span. */
      const windowWalls = walls.filter((wall) => wall.c.every((value, index) => value === span[index]));
      expect(windowWalls).toHaveLength(2);
      /** @type {typeof walls[number]} The wall that blocks movement and lets sight through. */
      const mover = windowWalls.find((wall) => wall.move === 20);
      /** @type {typeof walls[number]} The one-sided close-up wall. */
      const closeup = windowWalls.find((wall) => wall.sight === 30);
      expect(mover).toMatchObject({
         move: 20,
         sight: 0,
      });
      expect(closeup).toMatchObject({
         move: 0,
         sight: 30,
         sightRange: 5,
      });
      /** @type {{ home: string, run: string, opening: string }} The flag of both window walls. */
      const windowFlag = {
         home: scene.levelId,
         run: 'r1',
         opening: 'o2',
      };
      expect(mover.flag).toEqual(windowFlag);
      expect(closeup.flag).toEqual(windowFlag);
      // Foundry's own sight test decides the direction: a ray from outside the window to inside it is blocked, and
      // the same ray from inside to outside is not. useThreshold is off so the proximity range does not apply.
      /** @type {{ inward: boolean, outward: boolean }} Whether sight collides in each direction. */
      const sight = await page.evaluate(
         ({ x, y }) => {
            /** @type {object} The sight polygon backend. */
            const backend = CONFIG.Canvas.polygonBackends.sight;
            /** @type {object} The test options. */
            const options = {
               type: 'sight',
               mode: 'any',
               useThreshold: false,
            };
            /** @type {{ x: number, y: number }} A point outside the window, across the wall from the inside point. */
            const outsidePoint = {
               x,
               y: y - 50,
            };
            /** @type {{ x: number, y: number }} A point inside the window. */
            const insidePoint = {
               x,
               y: y + 50,
            };
            return {
               inward: backend.testCollision(outsidePoint, insidePoint, options),
               outward: backend.testCollision(insidePoint, outsidePoint, options),
            };
         },
         {
            x: scene.sceneX + 520,
            y: scene.sceneY + 100,
         },
      );
      expect(sight).toMatchObject({
         inward: true,
         outward: false,
      });
   });

   test('a second commit replaces only its own walls and keeps a hand-made wall', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Replace', 1);
      await draftRun(scene);
      /** @type {Awaited<ReturnType<typeof callTool>>} The first commit. */
      const first = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(first.isError, first.text).toBe(false);
      await createHandMadeWalls(page, scene.id, 1, [scene.levelId]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The second commit. */
      const second = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(second.isError, second.text).toBe(false);
      expect(second.json.deleted).toBe(first.json.created);
      expect(second.json).toMatchObject({
         created: first.json.created,
         keptModule: 0,
         keptOther: 1,
      });
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls now on the scene. */
      const walls = await readWalls(page, scene.id);
      expect(walls.filter((wall) => wall.flag?.run === 'r1' && wall.flag?.home === scene.levelId)).toHaveLength(
         second.json.created,
      );
      expect(walls.filter((wall) => wall.flag === undefined)).toHaveLength(1);
   });

   test('under Ask the approval window opens and approving deletes the old walls', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Ask');
      await draftRun(scene, [], true);
      /** @type {Awaited<ReturnType<typeof callTool>>} The first commit. */
      const first = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(first.isError, first.text).toBe(false);
      // Two runs give at least two old walls, so the one window below carries every one of them.
      expect(first.json.created).toBeGreaterThanOrEqual(2);
      /** @type {string[]} The ids of the walls the first commit wrote. */
      const firstIds = (await readWalls(page, scene.id)).map((wall) => wall.id);
      await setMapDeletes(page, 'ask');
      // An agent endpoint asks the MCP client, which answers no approval question; the approval window opens only on
      // a human endpoint, and map_commit does not need the DOM, so it routes there.
      await useHumanEndpoint(page);
      // A drawn canvas renders often enough to hold the page's main thread for over 1,000 ms per click; the window
      // and the deletes do not use the render loop, so it is paused and the afterEach restarts it.
      await page.evaluate(() => canvas.app.ticker.stop());
      /** @type {Promise<Awaited<ReturnType<typeof callTool>>>} The second commit, waiting on the GM. */
      const pending = callTool(client, 'wiretap-markup__map_commit', {
         scene: scene.id,
         reason: 'E2E replace of earlier markup walls',
      });
      // A failed assertion below must not leave the call unanswered, so a rejection is observed here and the window
      // is denied in the finally block.
      pending.catch(() => undefined);
      /** @type {Awaited<ReturnType<typeof callTool>>} The second commit's result. */
      let second;
      /** @type {boolean} True once the approve click starts, so the finally block never denies an approved window. */
      let approved = false;
      try {
         await expect(page.locator(APPROVAL_WINDOW)).toHaveCount(1, { timeout: POLL_MS });
         /** @type {string} The window's visible text. */
         const windowText = await page.locator(APPROVAL_WINDOW).innerText({ timeout: POLL_MS });
         expect(windowText).toContain('Maps');
         expect(windowText).toContain('E2E replace of earlier markup walls');
         approved = true;
         await page.locator(APPROVE_THIS_REQUEST).click({ timeout: POLL_MS });
         second = await pending;
      } finally {
         if (!approved) {
            await denyOpenWindow(page, pending);
         }
      }
      expect(second.isError, second.text).toBe(false);
      expect(second.json.deleted).toBe(first.json.created);
      expect(second.json.deleteError).toBeUndefined();
      /** @type {string[]} The ids of the walls now on the scene. */
      const nowIds = (await readWalls(page, scene.id)).map((wall) => wall.id);
      expect(nowIds).toHaveLength(second.json.created);
      expect(nowIds.filter((id) => firstIds.includes(id))).toEqual([]);
   });

   test('approve for this turn lets a later commit of the same session delete without a window', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Turn');
      await draftRun(scene);
      // A turn grant covers the asking MCP session for five minutes, so this test asks from its own session and
      // closes it: the grant then answers no window another test expects.
      const turnClient = await connectMcp();
      try {
         await expect
            .poll(async () => (await turnClient.listTools()).tools.map((tool) => tool.name), { timeout: POLL_MS })
            .toContain('wiretap-markup__map_commit');
         /** @type {Awaited<ReturnType<typeof callTool>>} The first commit. */
         const first = await callTool(turnClient, 'wiretap-markup__map_commit', { scene: scene.id });
         expect(first.isError, first.text).toBe(false);
         await setMapDeletes(page, 'ask');
         await useHumanEndpoint(page);
         await page.evaluate(() => canvas.app.ticker.stop());
         /** @type {Promise<Awaited<ReturnType<typeof callTool>>>} The second commit, waiting on the GM. */
         const pending = callTool(turnClient, 'wiretap-markup__map_commit', { scene: scene.id });
         pending.catch(() => undefined);
         /** @type {Awaited<ReturnType<typeof callTool>>} The second commit's result. */
         let second;
         /** @type {boolean} True once the approve click starts, so the finally never denies an approved window. */
         let approved = false;
         try {
            await expect(page.locator(APPROVAL_WINDOW)).toHaveCount(1, { timeout: POLL_MS });
            approved = true;
            await page.locator(APPROVE_FOR_TURN).click({ timeout: POLL_MS });
            second = await pending;
         } finally {
            if (!approved) {
               await denyOpenWindow(page, pending);
            }
         }
         expect(second.isError, second.text).toBe(false);
         expect(second.json.deleted).toBe(first.json.created);
         expect(second.json.deleteError).toBeUndefined();
         // The answered window closes with Foundry's close animation; it is gone before the third commit starts, so a
         // window seen below is the third commit's own.
         await expect(page.locator(APPROVAL_WINDOW)).toHaveCount(0, { timeout: POLL_MS });

         /** @type {Awaited<ReturnType<typeof callTool>>} The edit that gives the third commit a changed draft. */
         const edit = await callTool(client, 'wiretap-markup__map_edit', {
            scene: scene.id,
            ops: [secondRunOp(scene)],
         });
         expect(edit.isError, edit.text).toBe(false);
         /** @type {Promise<Awaited<ReturnType<typeof callTool>>>} The third commit, covered by the grant. */
         const third = callTool(turnClient, 'wiretap-markup__map_commit', { scene: scene.id });
         third.catch(() => undefined);
         /** @type {Awaited<ReturnType<typeof settleOrWindow>>} The third commit's outcome. */
         let outcome;
         try {
            outcome = await settleOrWindow(page, third);
         } finally {
            if (outcome === undefined || outcome.windowOpened) {
               await denyOpenWindow(page, third);
            }
         }
         expect(outcome.windowOpened, 'the third commit opened an approval window').toBe(false);
         await expect(page.locator(APPROVAL_WINDOW)).toHaveCount(0, { timeout: POLL_MS });
         expect(outcome.result.isError, outcome.result.text).toBe(false);
         expect(outcome.result.json.deleted).toBe(second.json.created);
         expect(outcome.result.json.deleteError).toBeUndefined();
      } finally {
         await turnClient.close();
      }
   });

   test('deny in the approval window keeps both sets and names APPROVAL_DENIED', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'WindowDeny');
      await draftRun(scene);
      /** @type {Awaited<ReturnType<typeof callTool>>} The first commit. */
      const first = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(first.isError, first.text).toBe(false);
      await setMapDeletes(page, 'ask');
      await useHumanEndpoint(page);
      await page.evaluate(() => canvas.app.ticker.stop());
      /** @type {Promise<Awaited<ReturnType<typeof callTool>>>} The second commit, waiting on the GM. */
      const pending = callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      pending.catch(() => undefined);
      /** @type {Awaited<ReturnType<typeof callTool>>} The second commit's result. */
      let second;
      /** @type {boolean} True once the deny click starts, so the finally block does not click it again. */
      let denied = false;
      try {
         await expect(page.locator(APPROVAL_WINDOW)).toHaveCount(1, { timeout: POLL_MS });
         denied = true;
         await page.locator(DENY).click({ timeout: POLL_MS });
         second = await pending;
      } finally {
         if (!denied) {
            await denyOpenWindow(page, pending);
         }
      }
      expect(second.isError, second.text).toBe(false);
      expect(second.json.deleteError.startsWith('APPROVAL_DENIED'), second.json.deleteError).toBe(true);
      expect(second.json).toMatchObject({
         deleted: 0,
         keptModule: first.json.created,
      });
      expect(await readWalls(page, scene.id)).toHaveLength(first.json.created + second.json.created);
   });

   test('under Always deny the commit keeps both sets and names the problem', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Deny');
      await draftRun(scene);
      /** @type {Awaited<ReturnType<typeof callTool>>} The first commit. */
      const first = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(first.isError, first.text).toBe(false);
      await setMapDeletes(page, 'deny');
      /** @type {Awaited<ReturnType<typeof callTool>>} The second commit, whose delete is refused. */
      const second = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(second.isError, second.text).toBe(false);
      expect(second.json).toMatchObject({
         created: first.json.created,
         deleted: 0,
         keptModule: first.json.created,
      });
      expect(second.json.deleteError).toContain('mapDeletes');
      expect(second.json.note).toContain('map_commit');
      expect(await readWalls(page, scene.id)).toHaveLength(first.json.created + second.json.created);
   });

   test('more than 20 hand-made walls needs userAsked, which keeps them', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Many', 1);
      await createHandMadeWalls(page, scene.id, OTHER_WALLS_ASK_LIMIT + 1, [scene.levelId]);
      await draftRun(scene);
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit without the user's word. */
      const refused = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(refused.isError).toBe(true);
      expect(refused.text).toContain('OTHER_WALLS_ASK');
      expect(await readWalls(page, scene.id)).toHaveLength(OTHER_WALLS_ASK_LIMIT + 1);
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit after the user agreed. */
      const asked = await callTool(client, 'wiretap-markup__map_commit', {
         scene: scene.id,
         userAsked: true,
      });
      expect(asked.isError, asked.text).toBe(false);
      expect(asked.json).toMatchObject({
         deleted: 0,
         keptOther: OTHER_WALLS_ASK_LIMIT + 1,
      });
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls now on the scene. */
      const walls = await readWalls(page, scene.id);
      expect(walls.filter((wall) => wall.flag === undefined)).toHaveLength(OTHER_WALLS_ASK_LIMIT + 1);
      expect(walls).toHaveLength(OTHER_WALLS_ASK_LIMIT + 1 + asked.json.created);
   });

   test('removeOtherWalls deletes the hand-made walls of the level', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Remove', 1);
      await createHandMadeWalls(page, scene.id, 3, [scene.levelId]);
      await draftRun(scene);
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit that removes the hand-made walls. */
      const commit = await callTool(client, 'wiretap-markup__map_commit', {
         scene: scene.id,
         removeOtherWalls: true,
      });
      expect(commit.isError, commit.text).toBe(false);
      expect(commit.json).toMatchObject({
         deleted: 3,
         keptOther: 0,
         keptModule: 0,
      });
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls now on the scene. */
      const walls = await readWalls(page, scene.id);
      expect(walls).toHaveLength(commit.json.created);
      expect(walls.every((wall) => wall.flag?.run === 'r1' && wall.flag?.home === scene.levelId)).toBe(true);
   });

   test('walls with no level count for the ask and are not deleted by removeOtherWalls', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'NoLevel');
      await createHandMadeWalls(page, scene.id, OTHER_WALLS_ASK_LIMIT + 1, []);
      await draftRun(scene);
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit that is refused until the user is asked. */
      const refused = await callTool(client, 'wiretap-markup__map_commit', {
         scene: scene.id,
         removeOtherWalls: true,
      });
      expect(refused.isError).toBe(true);
      expect(refused.text).toContain('OTHER_WALLS_ASK');
      /** @type {Awaited<ReturnType<typeof callTool>>} The commit that asks to remove the other walls. */
      const commit = await callTool(client, 'wiretap-markup__map_commit', {
         scene: scene.id,
         removeOtherWalls: true,
         userAsked: true,
      });
      expect(commit.isError, commit.text).toBe(false);
      expect(commit.json).toMatchObject({
         deleted: 0,
         keptOther: 0,
         keptModule: 0,
      });
      /** @type {Awaited<ReturnType<typeof readWalls>>} The walls now on the scene. */
      const walls = await readWalls(page, scene.id);
      expect(walls.filter((wall) => wall.flag === undefined)).toHaveLength(OTHER_WALLS_ASK_LIMIT + 1);
      expect(walls).toHaveLength(OTHER_WALLS_ASK_LIMIT + 1 + commit.json.created);
   });

   test('an unclassified opening blocks the commit and writes nothing', async ({ page }) => {
      /** @type {TestScene} The viewed test scene. */
      const scene = await viewedScene(page, 'Unclassified');
      await draftRun(scene, [
         {
            points: [
               scene.sceneX + 300,
               scene.sceneY + 100,
               scene.sceneX + 340,
               scene.sceneY + 100,
            ],
         },
      ]);
      /** @type {Awaited<ReturnType<typeof callTool>>} The refused commit. */
      const commit = await callTool(client, 'wiretap-markup__map_commit', { scene: scene.id });
      expect(commit.isError).toBe(true);
      expect(commit.text).toContain('OPENING_UNCLASSIFIED');
      expect(await readWalls(page, scene.id)).toHaveLength(0);
   });
});
