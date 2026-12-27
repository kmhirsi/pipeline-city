// Screen 05 (Load confirm) of `tools/menu-matrix.mjs`: ticket #37, SPEC §5.5. Run at every viewport, with and without an autosave.
import { check, checkNoPageError } from './menu-matrix-check.mjs';
import { RED_ON_WALL, outDir } from './menu-matrix-config.mjs';
import { bodyText, colourOf, fits, fixtureText, openMenu, settle } from './menu-matrix-page.mjs';

/** @typedef {import('playwright-core').Page} Page */

const pickFile = async (/** @type {Page} */ page, /** @type {string} */ name, /** @type {string} */ text) =>
  page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

/** The question's text: its title, its two save lines and its key hints. */
const questionText = async (/** @type {Page} */ page, /** @type {string} */ tag, /** @type {boolean} */ withSave) => {
  const body = await bodyText(page);
  check(/load this\s*game\?/iu.test(body), `${tag}: title "Load this game?"`);
  check(
    withSave ? /your save\s*Level \d+ · \$/iu.test(body) : /your save\s*none/iu.test(body),
    `${tag}: "Your save" line ${withSave ? 'shows the autosave' : 'reads "none"'}`,
  );
  check(/this file\s*Level \d+ · \$/iu.test(body), `${tag}: "This file" line shows the file`);
  // (the key hints are hidden on a phone: the touch screen has no keys)
  const hintsShown = await page.evaluate(() => {
    const h = document.querySelector('.loadconfirm .pl-hints');
    return h !== null && getComputedStyle(h).display !== 'none';
  });
  check(
    !hintsShown || /move\s*Enter\s*confirm\s*Esc\s*cancel/iu.test(body),
    `${tag}: a displayed hint line has its text (shown ${hintsShown})`,
  );
};

const focusAndColour = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const focused = await page.evaluate(() => (document.activeElement?.textContent ?? '').trim());
  check(focused.startsWith('Cancel'), `${tag}: Cancel has focus (${focused})`);
  const colour = await colourOf(page, 'Replace save and load');
  check(colour === RED_ON_WALL, `${tag}: the hero label is red (${String(colour)})`);
};

/** The order of the screen, read from the boxes: the facts, then Cancel, then Replace, all inside the window and not overlapping. */
const positions = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const box = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.pl-menu.loadconfirm .pl-row')];
    const find = (/** @type {string} */ start) => rows.find((b) => (b.textContent ?? '').trim().startsWith(start));
    const [facts, cancel, replace] = [
      document.querySelector('.pl-menu.loadconfirm .pl-facts'),
      find('Cancel'),
      find('Replace save and load'),
    ].map((el) => {
      const r = el?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom } : null;
    });
    return { facts, cancel, replace, vh: innerHeight };
  });
  const { facts, cancel, replace, vh } = box;
  check(
    facts !== null && cancel !== null && facts.bottom <= cancel.top + 1,
    `${tag}: the facts box lies above Cancel (${String(facts?.bottom)} <= ${String(cancel?.top)})`,
  );
  check(
    cancel !== null && replace !== null && cancel.bottom <= replace.top + 1,
    `${tag}: Cancel lies above Replace (${String(cancel?.bottom)} <= ${String(replace?.top)})`,
  );
  check(
    replace !== null && replace.bottom <= vh + 1,
    `${tag}: Replace lies inside the window (${String(replace?.bottom)} <= ${vh})`,
  );
};

/** An unreadable file: no question, the toast names the problem. */
const unreadable = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  await page.getByRole('button', { name: /^Cancel/u }).click();
  await page.waitForTimeout(200);
  await pickFile(page, 'bad.json', 'not json');
  await page.waitForTimeout(300);
  const after = await bodyText(page);
  check(
    after.includes('not a Pipeline City save') && !/load this\s*game\?/iu.test(after),
    `${tag}: an unreadable file gives a toast and no question`,
  );
};

export async function loadScreen(
  /** @type {import('playwright-core').Browser} */ browser,
  /** @type {import('./menu-matrix-page.mjs').Viewport} */ vp,
  /** @type {boolean} */ withSave,
) {
  const { ctx, page, errors } = await openMenu(browser, vp, withSave);
  const tag = `${vp.name} ${vp.w}x${vp.h} 05 ${withSave ? 'with save' : 'no save'}`;
  await pickFile(page, 'save.json', fixtureText());
  const replace = page.getByRole('button', { name: /^Replace save and load/u });
  await settle(replace);
  await page.waitForTimeout(900); // the menu fades in
  check((await replace.count()) === 1, `${tag}: the Load confirm screen shows "Replace save and load"`);
  await questionText(page, tag, withSave);
  await focusAndColour(page, tag);
  if (vp.name === 'desktop') {
    await positions(page, tag);
  }
  await fits(page, tag);
  await page.screenshot({ path: `${outDir}/05-load-confirm-${withSave ? 'save' : 'nosave'}-${vp.name}.png` });
  if (withSave) {
    await unreadable(page, tag);
  }
  checkNoPageError(errors, tag);
  await ctx.close();
}
