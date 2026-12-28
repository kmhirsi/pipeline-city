// The menu and the lenses of the HUD, for `tools/menu-matrix-hud.mjs`. The menu has six rows. On a phone the lenses are a branch of the dock. On the desktop the lens buttons are on
// the dock.
import { check } from './menu-matrix-check.mjs';
import { outDir } from './menu-matrix-config.mjs';
import { visible } from './menu-matrix-page.mjs';

/** @typedef {import('playwright-core').Page} Page */
/** @typedef {import('./menu-matrix-page.mjs').Viewport} Viewport */

const tagOf = (/** @type {Viewport} */ vp) => `hud ${vp.name} ${vp.w}x${vp.h}`;

const menuClosed = async (/** @type {Page} */ page) => (await page.locator('.pl-menu.paused').count()) === 0;

/** Opens the menu and checks its six rows. The machine status, the power bill and the slow motion are not rows of it any more. */
const menuRows = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  await page.click('[aria-label="Menu"]');
  await page.waitForSelector('.pl-menu.paused', { timeout: 5000 });
  const rows = await page.locator('.pl-menu.paused .pl-spine .pl-row .pl-label').allTextContents();
  check(
    rows.join('|') === 'Resume|Save now|Files|Settings|Help|Main menu',
    `${tag}: the menu has six rows (${rows.join(', ')})`,
  );
  check(
    (await page.locator('.pl-menu.paused .pl-util, .pl-menu.paused .pl-sub-item[title^="Power bill"]').count()) === 0,
    `${tag}: the menu has no Tools list and no power bill row`,
  );
};

export async function menu(/** @type {Page} */ page, /** @type {Viewport} */ vp) {
  const tag = tagOf(vp);
  await menuRows(page, tag);
  await page.screenshot({ path: `${outDir}/hud-${vp.name}-menu.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check(await menuClosed(page), `${tag}: Escape closes the menu`);
}

/** Clicks, then waits for the HUD to settle. */
const tap = async (/** @type {Page} */ page, /** @type {string} */ selector) => {
  await page.locator(selector).click();
  await page.waitForTimeout(150);
};

const branchClosed = async (/** @type {Page} */ page) => (await page.locator('.lens-branch.open').count()) === 0;

/** The branch opens from the one Lens button, shows both lenses, and Escape closes it. */
const branch = async (/** @type {Page} */ page, /** @type {Viewport} */ vp) => {
  const tag = tagOf(vp);
  check(
    (await page.locator('.lens-toggle').isVisible()) && !(await visible(page, '[data-hud="lens"]')),
    `${tag}: the dock has one Lens button, the lenses are in its branch`,
  );
  await tap(page, '.lens-toggle');
  check((await page.locator('.lens-branch.open').count()) === 1, `${tag}: the Lens button opens its branch`);
  check(
    (await page.locator('.lens-pop [data-hud="lens"]').isVisible()) &&
      (await page.locator('.lens-pop [data-hud="airflow"]').isVisible()),
    `${tag}: the branch shows Power and Airflow`,
  );
  await page.screenshot({ path: `${outDir}/hud-${vp.name}-lens.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check(await branchClosed(page), `${tag}: Escape closes the branch`);
  check(
    await page.evaluate(() => document.activeElement?.classList.contains('lens-toggle') ?? false),
    `${tag}: Escape gives the focus back to the Lens button`,
  );
};

/** A click outside and a pick close the branch; the Lens button reads the lens that is on. */
const picks = async (/** @type {Page} */ page, /** @type {Viewport} */ vp) => {
  const tag = tagOf(vp);
  const toggleText = async () => {
    const text = await page.locator('.lens-toggle').textContent();
    return text.trim();
  };
  await tap(page, '.lens-toggle');
  await page.mouse.click(vp.w / 2, vp.h * 0.3);
  await page.waitForTimeout(150);
  check(await branchClosed(page), `${tag}: a click outside closes the branch`);
  await tap(page, '.lens-toggle');
  await tap(page, '.lens-pop [data-hud="lens"]');
  check(await branchClosed(page), `${tag}: a pick closes the branch`);
  const on = await toggleText();
  check(
    on.endsWith('Power') && (await page.getAttribute('[data-hud="lens"]', 'aria-pressed')) === 'true',
    `${tag}: the Lens button reads the lens on (Power)`,
  );
  await tap(page, '.lens-toggle');
  await tap(page, '.lens-pop [data-hud="lens"]');
  const off = await toggleText();
  check(off.endsWith('Overlay'), `${tag}: the Overlay button reads Overlay when no overlay is on`);
};

/** The desktop dock: the Power overlay's button, and the P key. */
const dock = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const pressed = async () => page.getAttribute('[data-hud="lens"]', 'aria-pressed');
  check(
    !(await visible(page, '.lens-toggle')) && (await visible(page, '[data-hud="lens"]')),
    `${tag}: the Power overlay's button is on the dock`,
  );
  await page.click('[data-hud="lens"]');
  await page.waitForTimeout(150);
  check((await pressed()) === 'true', `${tag}: a click turns the Power overlay on`);
  await page.keyboard.press('p');
  await page.waitForTimeout(150);
  check((await pressed()) === 'false', `${tag}: the P key turns it off`);
};

/** The phone has the Lens branch on the dock (Escape, a click outside and a pick close it); the desktop has the buttons on the dock. */
export async function lenses(/** @type {Page} */ page, /** @type {Viewport} */ vp, /** @type {boolean} */ phone) {
  if (!phone) {
    await dock(page, tagOf(vp));
    return;
  }
  await branch(page, vp);
  await picks(page, vp);
}
