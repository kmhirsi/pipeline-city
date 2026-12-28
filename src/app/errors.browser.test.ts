// The error and offline states in the real app (ticket #45: "Each state shows a plain message and a way forward, with no dead end" and
// "Each state is reachable in a test and covered by the browser script"). Gated: it runs only with T44_BROWSER=1 (the same gate as
// src/features/tutorial/ui/first-frame.browser.test.ts), because it needs a dev server and Chrome.
//   1. offline: the browser goes offline on the main menu; the notice says so and says what to do (reload once back online).
//   2. crash: the sim reports a crash in a running game; the crash screen says what happened, that it is paused, and offers copy,
//      download and close; Close returns to the game.
//   3. boot failure: no WebGL; the dark room stays, says why in plain words, and shows Try again.
//   4. Starting: after Start the menu is replaced by "Starting..." (a status line); when the world cannot start, the notice says to try again
//      and the menu is back (no dead end).
//   5. a corrupt file: a notice with a next step, and the main menu stays (it never opens the Load confirm screen).
//   6. a failed export: a notice that says the save is unchanged and what to try.
// Each one checks that the text is shown and that its size is at least 1 rem on the page (the computed size against the root size; a soft
// check, so a too-small size is named and the other checks of the test still run).
// The crash and the export reach the app's own store with a module import from the page (`/src/app/store.ts`, the module the app runs): the
// sim does not crash on request, and the real download dialog cannot be failed from outside.
// Waits are all bounded: LOAD_MS (the dev server answers), BOOT_MS (the world builds), STEP_MS (every other action). A timeout names what the
// page said (page errors) instead of only the selector. Each test loads its own page (layout.harness.ts).
import { describe, expect, it } from 'vitest';
import type * as playwright from 'playwright-core';
import * as harness from './layout.harness';
import { sleep } from './layout.servers';

declare const Buffer: { from: (text: string) => unknown };
const { BOOT_MS, STEP_MS } = harness;
const TEST_MS = harness.OPEN_MS;
const MENU = { w: 1280, h: 720 };

/** A game that runs: the first tutorial card shows. */
async function runningGame(stage: harness.Stage): Promise<playwright.Page> {
  const opened = await stage.open({ w: 1920, h: 1080 });
  await harness.told(opened, async () => harness.startGame(opened.page));
  return opened.page;
}

/** The visible text of the first element that matches, normalised. */
const textOf = async (page: playwright.Page, sel: string): Promise<string> => {
  // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- innerText is the visible text; textContent has the hidden text too
  const text = await page.locator(sel).first().innerText();
  return text.replaceAll(/\s+/gu, ' ').trim();
};

/** Soft check: the element's computed font size is at least the root's (1 rem). */
async function expectOneRem(page: playwright.Page, sel: string, what: string): Promise<void> {
  const { px, root } = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (el === null) {
      throw new Error(`nothing matches ${s}`);
    }
    // Number() of a CSS length is NaN because of its unit: parseFloat reads the number.
    return {
      // oxlint-disable-next-line unicorn/prefer-number-coercion -- the value has a unit ("16px")
      px: Number.parseFloat(getComputedStyle(el).fontSize),
      // oxlint-disable-next-line unicorn/prefer-number-coercion -- the value has a unit ("16px")
      root: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
    };
  }, sel);
  expect.soft(px, `${what}: ${px}px is under 1 rem (${root}px)`).toBeGreaterThanOrEqual(root - 0.01);
}

/** Run a script in the page against the app's own store module. */
const inStore = async (page: playwright.Page, body: string): Promise<unknown> =>
  page.evaluate(`import('/src/app/store.ts').then((store) => { ${body} })`);

/** Runs in the page before its scripts (so it must stand alone): no WebGL context, as in a browser without WebGL. */
function blockWebgl(): void {
  const proto = HTMLCanvasElement.prototype;
  // oxlint-disable-next-line typescript/unbound-method -- the Proxy hands the canvas on as `this`
  proto.getContext = new Proxy(proto.getContext, {
    apply(target, canvas, args: unknown[]) {
      if (/webgl/iu.test(String(args[0]))) {
        return null;
      }
      const context: unknown = Reflect.apply(target, canvas, args);
      return context;
    },
  });
}

interface BadFile {
  name: string;
  body: string;
  says: RegExp;
}
const NOT_JSON: BadFile = { name: 'not-json.json', body: 'this is not json {', says: /not a pipeline city save/iu };
const WRONG_SHAPE: BadFile = {
  name: 'wrong-shape.json',
  body: '{"hello":"world"}',
  says: /cannot be loaded.*(?:another version|damaged)/iu,
};

/** Picks the file on the main menu and checks the notice and that the menu stays. Waits until the notice has gone. */
async function expectRefused(page: playwright.Page, file: BadFile): Promise<void> {
  await page.setInputFiles('input[type="file"]', {
    name: file.name,
    mimeType: 'application/json',
    buffer: Buffer.from(file.body),
  });
  await page.waitForSelector('.notice[role="alert"]');
  const said = await textOf(page, '.notice');
  expect(said, `${file.name}: says why`).toMatch(file.says);
  expect(said, `${file.name}: a next step`).toMatch(/pick another file|go back to the menu/iu);
  expect(said, `${file.name}: not the raw error`).not.toMatch(/^Not now|save:|SyntaxError|Unexpected token/u);
  await expectOneRem(page, '.notice', `the notice for ${file.name}`);
  const menu = page.locator('button.mm-btn:has-text("New game")');
  await expect(menu.isVisible(), `${file.name}: the menu stays`).resolves.toBe(true);
  await expect(page.locator('.starting').count(), `${file.name}: nothing starts`).resolves.toBe(0);
  // (the notice goes by itself after 6 s, `NOTICE_MS`: on the menu the Dismiss button lies under the menu's own stack and takes no click)
  await page.waitForSelector('.notice', { state: 'detached', timeout: STEP_MS });
}

const REPORT_BUTTONS = ['Copy report', 'Download report', 'Close'];

describe.skipIf(!harness.GATE)('error and offline states in the browser (ticket #45)', () => {
  const stage = harness.useStage();

  it(
    '1. offline: the notice says you are offline, that the game still runs, and to reload once back online',
    async () => {
      const { page } = await stage.open(MENU);
      await page.context().setOffline(true);
      // (the page follows the browser's `offline` event: `watchConnection`, app/main.tsx)
      await page.waitForSelector('.notice[role="alert"]');
      const said = await textOf(page, '.notice');
      expect(said).toMatch(/you are offline/iu);
      expect(said).toMatch(/still runs/iu);
      expect(said).toMatch(/reconnect/iu);
      expect(said).toMatch(/reload the page/iu);
      expect(said, 'a plain message, not a raw error').not.toMatch(/^Not now|undefined|\[object/u);
      await expectOneRem(page, '.notice', 'the offline notice');
      const dismiss = page.locator('.notice button[aria-label="Dismiss"]');
      await expect(dismiss.count(), 'the notice can be dismissed').resolves.toBe(1);
      // (offline is not a dead end: the menu is still there and its buttons work)
      await expect(page.locator('button.mm-btn:has-text("New game")').isVisible()).resolves.toBe(true);
    },
    TEST_MS,
  );

  it(
    '2. crash: the screen says what happened and that it is paused, offers copy, download and close, and Close goes back to the game',
    async () => {
      const page = await runningGame(stage);
      const report = {
        version: 1,
        headline: 'The simulation stopped on a bad jump at tick 412.',
        text: 'CRASH\nbad jump',
        error: { name: 'Error', message: 'bad jump' },
        at: '2026-01-01T00:00:00.000Z',
        tick: 412,
        phase: 'run',
        cycles: 1000,
        fault: { pc: null, where: 'none' },
        faultCore: 0,
        tpm: null,
        os: null,
        machine: null,
        parts: [],
        cores: [],
        jobs: [],
        keys: { plugged: null, spool: [], tray: 0 },
        regions: [],
        windows: [],
        events: [],
        save: null,
      };
      await inStore(page, `store.crash.value = ${JSON.stringify(report)};`);
      await page.waitForSelector('.modal.crash');
      const said = await textOf(page, '.modal.crash');
      expect(said).toMatch(/the simulation crashed/iu);
      expect(said).toMatch(/it is paused so nothing is lost/iu);
      expect(said, 'the headline says what it was doing').toContain(report.headline);
      expect(said, 'and says what to do: send the report').toMatch(/copy or download the report and send it/iu);
      const shown = await Promise.all(
        REPORT_BUTTONS.map(async (name) => {
          const count = await page.locator('.modal.crash button', { hasText: name }).count();
          return [name, count > 0];
        }),
      );
      expect(shown, 'each report button is there').toStrictEqual(REPORT_BUTTONS.map((name) => [name, true]));
      await expectOneRem(page, '.modal.crash .pplain', 'the crash message');
      await expectOneRem(page, '.modal.crash .crash-line', 'the crash headline');
      await page.locator('.modal.crash .pactions button', { hasText: /^Close$/u }).click();
      await page.waitForSelector('.modal.crash', { state: 'detached' });
      const welcome = page.locator('[data-step="welcome"]');
      await expect(welcome.count(), 'the game is still there after Close').resolves.toBeGreaterThan(0);
    },
    TEST_MS,
  );

  it(
    '3. boot failure (no WebGL): the dark room stays, says why in plain words, tells what to try, and shows Try again',
    async () => {
      // The renderer asks the canvas for a WebGL context; a browser without WebGL answers null.
      const { page } = await stage.open({
        w: 390,
        h: 844,
        setup: async (ctx) => {
          await ctx.addInitScript(blockWebgl);
        },
        until: '#boot.fail',
      });
      await expect(textOf(page, '#boot .boot-stage')).resolves.toMatch(/webgl is not available|could not start/iu);
      const help = await textOf(page, '#boot .boot-help');
      expect(help, 'a way forward in the help text').toMatch(/hardware acceleration|another browser|reload the page/iu);
      await expect(page.locator('#boot .boot-help').isVisible(), 'the help is visible').resolves.toBe(true);
      const retry = page.locator('#boot .boot-retry');
      await expect(retry.isVisible(), 'Try again is visible').resolves.toBe(true);
      // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- innerText is the text the player sees
      await expect(retry.innerText()).resolves.toMatch(/try again/iu);
      const onMenu = page.locator('#boot').evaluate((el) => el.classList.contains('menu'));
      await expect(onMenu, 'the screen covers the menu again').resolves.toBe(false);
      // (on a phone, 390 x 844: a size in vmin would be about 8 px)
      await expectOneRem(page, '#boot .boot-help', 'the boot help');
      await expectOneRem(page, '#boot .boot-retry', 'the boot Try again button');
    },
    TEST_MS,
  );

  it(
    '4a. Starting: after Start the menu gives way to a status line, "Starting..." or "Getting the room ready..."',
    async () => {
      // The world's worker answers after 2.5 s, so the Starting line is on screen for a bounded, known time.
      const { page } = await stage.open({
        ...MENU,
        setup: async (ctx) => {
          await ctx.route(/\/worker\/worker\.ts/u, async (route) => {
            await sleep(2500);
            await route.continue();
          });
        },
      });
      await harness.pressStart(page);
      await page.waitForSelector('.starting[role="status"]', { timeout: BOOT_MS });
      await expect(textOf(page, '.starting')).resolves.toMatch(/starting|getting the room ready/iu);
      await expectOneRem(page, '.starting', 'the Starting line');
      // (it is not a dead end: the game comes)
      await page.waitForSelector('.starting', { state: 'detached', timeout: BOOT_MS });
    },
    TEST_MS,
  );

  it(
    '4b. Starting, and the world cannot start: the notice says to try again, and the menu is back',
    async () => {
      const { page } = await stage.open({
        ...MENU,
        setup: async (ctx) => {
          await ctx.route(/\/worker\/worker\.ts/u, async (route) => route.abort());
        },
      });
      await harness.pressStart(page);
      await page.waitForSelector('.notice[role="alert"]', { timeout: BOOT_MS });
      const said = await textOf(page, '.notice');
      expect(said).toMatch(/could not start/iu);
      expect(said).toMatch(/try again, or use another browser/iu);
      await expectOneRem(page, '.notice', 'the could-not-start notice');
      await expect(page.locator('.starting').count(), 'Starting is gone').resolves.toBe(0);
      await page.waitForSelector('button.mm-btn:has-text("New game")');
    },
    TEST_MS,
  );

  // oxlint-disable-next-line vitest/expect-expect -- `expectRefused` has the assertions
  it(
    '5. a corrupt save file: a notice with a next step, the menu stays, and no Load confirm screen opens',
    async () => {
      const { page } = await stage.open(MENU);
      // (one page takes the two files, one after the other)
      await expectRefused(page, NOT_JSON);
      await expectRefused(page, WRONG_SHAPE);
    },
    TEST_MS,
  );

  it(
    '6. a failed export: the notice says the save is unchanged and what to try',
    async () => {
      const page = await runningGame(stage);
      // (the download step throws, as it does when the browser refuses a download)
      await page.evaluate(() => {
        URL.createObjectURL = () => {
          throw new Error('refused');
        };
      });
      await inStore(page, 'store.exportSave();');
      await page.waitForSelector('.notice[role="alert"]', { timeout: STEP_MS });
      const said = await textOf(page, '.notice');
      expect(said).toMatch(/could not be saved/iu);
      expect(said).toMatch(/your save is unchanged/iu);
      expect(said).toMatch(/try again|download settings/iu);
      await expectOneRem(page, '.notice', 'the failed-export notice');
    },
    TEST_MS,
  );
});
