// Screen 04 (New game) of `tools/menu-matrix.mjs`: ticket #37, SPEC §5.4. Run at every viewport, with and without an autosave.
import { check, checkNoPageError } from './menu-matrix-check.mjs';
import { RED_ON_WALL, outDir } from './menu-matrix-config.mjs';
import { bodyText, fits, openMenu, settle } from './menu-matrix-page.mjs';

/** @typedef {import('playwright-core').Page} Page */

/** Opens the screen, checks its hero button and its warning, and gives the hero. */
const heroOf = async (/** @type {Page} */ page, /** @type {string} */ tag, /** @type {boolean} */ withSave) => {
  await page.getByRole('button', { name: /^New game/u }).click();
  // (the key cap is a ::after of the button, so its accessible name reads "StartEnter": find it by class, read its text)
  const hero = page.locator('.ng-win .ng-foot .pl-row.hero');
  await settle(hero);
  // (the window comes in over 240 ms: the layout check and the screenshot wait for it)
  await page.waitForTimeout(400);
  const label = ((await hero.textContent()) ?? '').trim();
  check(label === (withSave ? 'Replace save and start' : 'Start'), `${tag}: the hero reads "${label}"`);
  check((await hero.count()) === 1, `${tag}: one hero button`);
  // the window shows `.ng-replaces` in its footer only when the start replaces a save, and the hero button turns red (class `bad`)
  const replaces = await page.locator('.ng-win .ng-foot .ng-replaces').allTextContents();
  check(
    withSave === (replaces.length === 1 && /Overwrites your autosave: Level \d+ · \$[\d,]+/u.test(replaces[0] ?? '')),
    `${tag}: the footer names the autosave only when a save exists (${replaces.join('|')})`,
  );
  const bad = await page.locator('.ng-foot .pl-row.hero.bad').count();
  check(bad === (withSave ? 1 : 0), `${tag}: the Start button is ${withSave ? 'red (bad)' : 'not red'}`);
  const border = await hero.evaluate((e) => getComputedStyle(e).borderTopColor);
  check(
    withSave ? border === RED_ON_WALL : border !== RED_ON_WALL,
    `${tag}: the hero border is ${withSave ? 'red' : 'not red'} (${border})`,
  );
  return hero;
};

const backAndAgain = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  await page
    .locator('.ng-foot')
    .getByRole('button', { name: /^Back$/u })
    .click();
  await page.waitForTimeout(300);
  check(await page.getByRole('button', { name: /^New game/u }).isVisible(), `${tag}: Back returns to the main menu`);
  await page.getByRole('button', { name: /^New game/u }).click();
};

export async function newGameScreen(
  /** @type {import('playwright-core').Browser} */ browser,
  /** @type {import('./menu-matrix-page.mjs').Viewport} */ vp,
  /** @type {boolean} */ withSave,
) {
  const { ctx, page, errors } = await openMenu(browser, vp, withSave);
  const tag = `${vp.name} ${vp.w}x${vp.h} 04 ${withSave ? 'with save' : 'no save'}`;
  const hero = await heroOf(page, tag, withSave);
  await fits(page, tag);
  await page.screenshot({ path: `${outDir}/04-new-game-${withSave ? 'save' : 'nosave'}-${vp.name}.png` });
  if (!withSave) {
    await backAndAgain(page, tag);
  }
  // two clicks reach the game: the hero starts it, and no second question appears
  await hero.first().click();
  await page.waitForTimeout(400);
  const asked = /Replace and start|Discard and start|This (?:replaces|discards)/u.test(await bodyText(page));
  check(!asked, `${tag}: the hero starts the game with no second confirm`);
  checkNoPageError(errors, tag);
  await ctx.close();
}
