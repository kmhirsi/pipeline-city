// Shared browser harness for the gated tests (ticket #47): pages of the game on the run's one dev server and one Chrome (layout.globalSetup.ts).
// Not a test file (no .test suffix).
//
// A test pays about ten seconds for a page that is booted and in a game. A file whose tests only look at the game opens one page in
// `beforeAll` and gives it each window size with `resize`; layout.browser.test.ts loads the game afresh at each size.
import { afterAll, afterEach, assert, beforeAll, beforeEach, expect, inject } from 'vitest';
import type * as playwright from 'playwright-core';
import { reachChrome } from './layout.servers';
import type { Size } from './layoutRects';

declare const process: { stderr: { write: (text: string) => boolean } };

export { GATE } from './layout.servers';
export const LOAD_MS = 60_000;
export const BOOT_MS = 60_000;
export const STEP_MS = 20_000;
/** A first page of a run: the dev server compiles the game, and Chrome its shaders. */
export const OPEN_MS = LOAD_MS + 2 * BOOT_MS;

/** The five window sizes of the layout pass (ticket #47). */
export const FIVE = [
  { w: 1920, h: 1080, name: 'desktop' },
  { w: 390, h: 844, name: 'phone' },
  { w: 360, h: 800, name: 'phone-small' },
  { w: 412, h: 915, name: 'phone-large' },
  { w: 844, h: 390, name: 'landscape' },
] as const;

/** How a page opens: its window, what it does before the page's own scripts, and what shows once it is there. */
export interface OpenOpts extends Size {
  readonly context?: playwright.BrowserContextOptions;
  readonly setup?: (ctx: playwright.BrowserContext) => Promise<void>;
  /** The selector to wait for: a row of the main menu by default. */
  readonly until?: string;
}

/** A page, and what it reported from its first script on: page errors and a crash in `errors`, the console's errors in `logged`. */
export interface Opened {
  readonly page: playwright.Page;
  readonly errors: string[];
  readonly logged: string[];
}

export interface Stage {
  /** A page in its own context, on the main menu (its rows show; the 3D world may still load). */
  open: (opts: OpenOpts) => Promise<Opened>;
  /** As `open`, and the 3D world is up: every row of the menu works. */
  openBooted: (opts: OpenOpts) => Promise<Opened>;
  /** As `openBooted`, in a new campaign with its welcome card skipped: the bare HUD. */
  openGame: (opts: OpenOpts) => Promise<Opened>;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Runs `act`. Its failure also says what the page reported, not only the selector that did not come. */
export async function told<T>({ errors }: Pick<Opened, 'errors'>, act: () => Promise<T>): Promise<T> {
  try {
    return await act();
  } catch (error) {
    const said = errors.slice(-5).join(' | ');
    throw new Error(`${messageOf(error)}\nthe page said: ${said === '' ? 'nothing' : said}`, { cause: error });
  }
}

/** Main menu, New game, Start (NewGame.tsx; Campaign and the tutorial are the defaults). */
export async function pressStart(page: playwright.Page): Promise<void> {
  await page.getByRole('button', { name: /^New game/u }).click();
  await page.waitForSelector('.pl-menu.newgame .pl-row.hero');
  await page.click('.pl-menu.newgame .pl-row.hero');
}

/** As `pressStart`, until the welcome card shows. */
export async function startGame(page: playwright.Page): Promise<void> {
  await pressStart(page);
  await page.waitForSelector('header.hud', { timeout: BOOT_MS });
  await page.waitForSelector('[data-step="welcome"]', { timeout: BOOT_MS });
}

/** Skips the tutorial from its welcome card, until the whole HUD is there (the card shows some seconds after the HUD, and holds most of it back). */
export async function skipWelcome(page: playwright.Page): Promise<void> {
  await page.locator('[data-step="welcome"] button', { hasText: /^Skip$/u }).click();
  await page.waitForSelector('.held', { state: 'detached' });
  await page.waitForSelector('[data-hud="shop"]');
}

/**
 * Waits until what moves on the page stands still: each animation that has an end is over (3 s at the most), and two frames were drawn.
 * The checks then measure the last frame of an opening, on a slow machine too.
 */
export async function settled(page: playwright.Page): Promise<void> {
  await page.evaluate(async () => {
    const until = performance.now() + 3000;
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets this function alone, so its helpers stay inside it
    const moving = (): Animation[] =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- as above
    const frame = async (): Promise<unknown> =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    await frame();
    while (moving().length > 0 && performance.now() < until) {
      // oxlint-disable-next-line no-await-in-loop -- a poll: each frame comes after the one before
      await frame();
    }
    await frame();
    await frame();
  });
}

/** Gives the page another window size, and waits until the layout stands still. */
export async function resize(page: playwright.Page, { w, h }: Size): Promise<void> {
  await page.setViewportSize({ width: w, height: h });
  await settled(page);
}

/** A new page of a context, on the game's address, that keeps what it reports. */
async function loadPage(ctx: playwright.BrowserContext, url: string, until: string): Promise<Opened> {
  const page = await ctx.newPage();
  const errors: string[] = [];
  const logged: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
  page.on('crash', () => errors.push('PAGE CRASHED'));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      logged.push(`console: ${m.text().slice(0, 200)}`);
    }
  });
  page.setDefaultTimeout(STEP_MS);
  await told({ errors }, async () => {
    await page.goto(url, { timeout: LOAD_MS });
    await page.waitForSelector(until, { timeout: LOAD_MS });
  });
  return { page, errors, logged };
}

/** Runs in the page: whether every row of the main menu works. */
const allRowsWork = (): boolean => document.querySelectorAll('.mm-btn:disabled').length === 0;

/** Waits on the main menu until the 3D world is up. */
async function booted(page: playwright.Page): Promise<void> {
  await page.waitForFunction(allRowsWork, null, { timeout: BOOT_MS });
}

/** Closes the pages of a list. (Chrome may be gone already, after a crash: closing then has nothing left to do.) */
async function shut(list: playwright.BrowserContext[]): Promise<void> {
  await Promise.allSettled(list.splice(0).map(async (ctx) => ctx.close()));
}

/** Registers the hooks of a `describe` that draws pages. A page closes after its test; one that a `beforeAll` opened, after the last test. */
export function useStage(): Stage {
  let browser: playwright.Browser | null = null;
  let inTest = false;
  const ofTest: playwright.BrowserContext[] = [];
  const ofFile: playwright.BrowserContext[] = [];

  beforeEach(() => {
    inTest = true;
    // (the default reporter prints nothing of a passing test before the end: a run that says nothing for a minute is stuck, not slow)
    process.stderr.write(`  running: ${String(expect.getState().currentTestName)}\n`);
  });
  afterEach(async () => {
    inTest = false;
    await shut(ofTest);
  }, STEP_MS);
  afterAll(async () => {
    await shut(ofFile);
    await browser?.close().catch(() => null);
    browser = null;
  }, STEP_MS);

  const open: Stage['open'] = async ({ w, h, context, setup, until = '.mm-btn' }) => {
    const stage = inject('stage');
    assert.exists(stage, 'the run has a dev server and a Chrome (T44_BROWSER=1)');
    if (browser?.isConnected() !== true) {
      browser = await reachChrome(stage.chrome);
    }
    const ctx = await browser.newContext({ ...context, viewport: { width: w, height: h } });
    (inTest ? ofTest : ofFile).push(ctx);
    await setup?.(ctx);
    return loadPage(ctx, stage.url, until);
  };
  const openBooted: Stage['openBooted'] = async (opts) => {
    const opened = await open(opts);
    await told(opened, async () => booted(opened.page));
    return opened;
  };
  const openGame: Stage['openGame'] = async (opts) => {
    const opened = await openBooted(opts);
    await told(opened, async () => {
      await startGame(opened.page);
      await skipWelcome(opened.page);
    });
    return opened;
  };
  return { open, openBooted, openGame };
}

/** One page for all the tests of a `describe`, opened before the first one. `page()` fails with a clear message when it did not open. */
export function sharedPage(open: () => Promise<Opened>): { page: () => playwright.Page; errors: () => string[] } {
  let opened: Opened | null = null;
  beforeAll(async () => {
    opened = await open();
  }, OPEN_MS);
  const get = (): Opened => {
    assert.exists(opened, 'the page of these tests opened');
    return opened;
  };
  return { page: () => get().page, errors: () => get().errors };
}
