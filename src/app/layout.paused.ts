// The way through the Paused menu for the gated tests (Paused.ts: Resume, Save now, Files, Settings, Help, Main menu; Files and Help open a
// list under their row). Not a test file; layout.harness.ts has the pages.
import type { Page } from 'playwright-core';
import { settled } from './layout.harness';

/** Opens the Paused menu from the game (Esc). */
export async function openPaused(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pl-menu.paused');
  await settled(page);
}

/** Presses Save now, and waits for its "Saved" toast. */
export async function saveNow(page: Page): Promise<void> {
  await page.locator('.pl-menu.paused .pl-row', { hasText: /^Save now/u }).click();
  await page.waitForSelector('.menu-toast');
  await settled(page);
}

/** The screens that the Paused menu opens: the row, the entry of the row's list, and what shows. */
const SCREENS = {
  'Settings (in game)': { row: /^Settings/u, entry: null, shows: '.pl-menu.settings' },
  Controls: { row: /^Help/u, entry: /^Controls/u, shows: '[aria-label="Controls"]' },
  'New game (in game)': { row: /^Files/u, entry: /^New game/u, shows: '.pl-menu.newgame' },
} as const;

/** Each screen of the in-game menu family, one after the other, from an open Paused menu: `look` runs on each, and Esc goes back. */
export async function eachPausedScreen(page: Page, look: (screen: string) => Promise<void>): Promise<void> {
  for (const [screen, { row, entry, shows }] of Object.entries(SCREENS)) {
    /* oxlint-disable no-await-in-loop -- one screen at a time on one page */
    await page.locator('.pl-menu.paused .pl-row', { hasText: row }).click();
    if (entry !== null) {
      await page.locator('.pl-menu.paused .pl-sub-item', { hasText: entry }).click();
    }
    await page.waitForSelector(shows);
    await settled(page);
    await look(screen);
    await page.keyboard.press('Escape');
    await page.waitForSelector(shows, { state: 'detached' });
    await page.waitForSelector('.pl-menu.paused');
    /* oxlint-enable no-await-in-loop */
  }
}

/** Closes the Paused menu with its Resume row. */
export async function resume(page: Page): Promise<void> {
  await page.locator('.pl-menu.paused .pl-row', { hasText: /^Resume/u }).click();
  await page.waitForSelector('.pl-menu.paused', { state: 'detached' });
}
