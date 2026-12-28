// Layout pass at five window sizes (ticket #47: "no overlap, no clipped control and no page error" on every screen, and "lists taller than
// the landscape screen scroll inside their own tab"). The game loads afresh at each size; the other layout files give one page each size.
// The screens of one run: the main menu, New game, Settings, Build my PC, Gallery, the first frame of a campaign game (the HUD with its
// welcome card), the HUD after Skip, the Shop, the Jobs, the Almanac, the Controls card (`?`) and the Paused menu (Esc).
// Gated: it runs only with T44_BROWSER=1, because it needs a dev server and Chrome.
// Each screen is read in the page (layout.snapshot.ts): every visible button, tab, field and link is boxed; then the pure rules of layoutRects.ts decide:
//   - no two controls overlap (a control inside another control is not an overlap, and two cut shapes that lock into each other are not);
//   - no control is outside the window, or cut off by an ancestor that clips it without scrolling (a scrolling list is exempt);
//   - the page itself does not scroll sideways or down (the layout fits the window);
//   - no element clips its content without a scroll bar (overflow hidden with more content than its box);
//   - no page error was reported on the way.
import { describe, expect, it } from 'vitest';
import type { Page } from 'playwright-core';
import * as harness from './layout.harness';
import { screenProblems } from './layout.snapshot';
import { ALMANAC, JOBS, SHOP, closeWindow, openWindow, placeProblems } from './layout.windows';

const TEST_MS = harness.OPEN_MS + 12 * harness.STEP_MS;

const firstLine = (error: unknown): string =>
  String(error instanceof Error ? error.message : error).replace(/\n[\s\S]*/u, '');

type Check = (screen: string) => Promise<void>;

/** A screen of the main menu: its row opens it, and Esc closes it again. */
async function menuScreen(
  page: Page,
  { row, shows, screen }: { row: RegExp; shows: string; screen: string },
  check: Check,
) {
  await page.getByRole('button', { name: row }).click();
  await page.waitForSelector(shows);
  await check(screen);
  await page.keyboard.press('Escape');
  await page.waitForSelector(shows, { state: 'detached' });
}

describe.skipIf(!harness.GATE)('layout at five viewport sizes in the browser (ticket #47)', () => {
  const stage = harness.useStage();

  it.each(harness.FIVE)(
    '$w x $h ($name): every screen fits, with no overlap, no clipped control and no page error',
    async ({ w, h, name }) => {
      const problems: string[] = [];
      const { page, errors } = await stage.openBooted({ w, h });
      const check: Check = async (screen) => {
        const found = await screenProblems(page);
        problems.push(...found.map((p) => `${name} ${screen}: ${p}`));
      };
      try {
        await check('main menu');
        await menuScreen(page, { row: /^New game/u, shows: '.pl-menu.newgame', screen: 'new game' }, check);
        await menuScreen(page, { row: /^Settings/u, shows: '.pl-menu.settings', screen: 'settings' }, check);
        await menuScreen(page, { row: /^Build my PC/u, shows: '.build.mode .bld-rail', screen: 'build my pc' }, check);
        await menuScreen(page, { row: /^Gallery/u, shows: '.gallery .bld-tile', screen: 'gallery' }, check);

        // a campaign game: its first frame (the welcome card), the HUD after Skip, and the windows of the dock
        await harness.startGame(page);
        await check('first frame');
        await harness.skipWelcome(page);
        await check('hud');
        for (const [win, screen] of [
          [SHOP, 'shop'],
          [JOBS, 'jobs'],
          [ALMANAC, 'almanac'],
        ] as const) {
          // oxlint-disable-next-line no-await-in-loop -- one window at a time on one page
          await openWindow(page, win);
          // oxlint-disable-next-line no-await-in-loop -- as above
          await check(screen);
          // oxlint-disable-next-line no-await-in-loop -- as above
          const place = await placeProblems(page, win);
          problems.push(...place.map((p) => `${name} ${screen}: ${p}`));
          // oxlint-disable-next-line no-await-in-loop -- as above
          await closeWindow(page);
        }

        // Controls: "?" opens the card, Escape closes it
        await page.keyboard.press('?');
        await page.waitForSelector('[aria-label="Controls"]');
        await check('controls');
        await page.keyboard.press('Escape');
        await page.waitForSelector('[aria-label="Controls"]', { state: 'detached' });

        // Paused, opened by Esc in the game
        await page.keyboard.press('Escape');
        await page.waitForSelector('.pl-menu.paused');
        await check('paused');
      } catch (error) {
        problems.push(`${name}: the run stopped: ${firstLine(error)}`);
      }
      problems.push(...errors.map((e) => `${name}: ${e}`));
      expect(problems.join('\n')).toBe('');
    },
    TEST_MS,
  );
});
