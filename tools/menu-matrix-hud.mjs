// The HUD of a campaign game for `tools/menu-matrix.mjs` (ticket #39, SPEC §5.12). Real clicks and keys. The phone layout is the one below
// 48em (ui.css, Hud.tsx's `phoneLayout`): the three top tabs stay, the speed shows one step that a tap advances, and the Overlay group is one
// button that opens a branch. This part starts the game and checks the tabs, the dock, the View ladder, the Overlay group, the pause and the speed.
import { check, checkNoPageError } from './menu-matrix-check.mjs';
import { outDir } from './menu-matrix-config.mjs';
import { lenses, menu } from './menu-matrix-hud-menu.mjs';
import { fits, openAnyway, visible } from './menu-matrix-page.mjs';

/** @typedef {import('playwright-core').Page} Page */

/** True when the GPU draws (a software renderer fails the check). */
const gpuDraws = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const renderer = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('webgl2');
    const e = g?.getExtension('WEBGL_debug_renderer_info');
    return e ? String(g?.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  const software = /swiftshader|llvmpipe|software/iu.test(renderer);
  check(!software, `${tag}: the GPU draws the board (renderer ${renderer})`);
  return !software;
};

/** The welcome card holds the clock and dims the board: its own Skip ends it, so the HUD is live. */
const skipTutorial = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  await page.evaluate(async () => {
    for (let i = 0; i < 80; i += 1) {
      const skip = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip');
      if (skip) {
        skip.click();
        return;
      }
      const dialog = document.querySelector('button.dlg');
      if (dialog instanceof HTMLElement) {
        dialog.click();
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 250);
      });
    }
  });
  try {
    await page.waitForFunction(() => !document.querySelector('.modal-back.dlg-back'), null, { timeout: 15_000 });
  } catch {
    // the check that follows reports it
  }
  check(
    (await page.locator('.modal-back.dlg-back').count()) === 0,
    `${tag}: the tutorial card is skipped (the clock runs)`,
  );
};

/** A campaign game: New game, Campaign, Start (the same two clicks as the new-game screen says). */
const startCampaign = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  await page.getByRole('button', { name: /^New game/u }).click();
  await page.locator('.ng-card[data-mode="campaign"]').click();
  await page.locator('.pl-menu.newgame .pl-row.hero').click();
  await page.waitForSelector('header.hud', { timeout: 60_000 });
  // the first frame frames the room again (shot.mjs waits for the same): a click before it would hit the room, not the HUD
  await page.waitForFunction(() => globalThis.__board?.renderer.domElement.style.pointerEvents !== 'none', null, {
    timeout: 60_000,
  });
  await page.waitForTimeout(2500);
  await skipTutorial(page, tag);
};

/** The controls of the three top tabs, the dock, the View ladder and the Overlay group. The HUD mounts after the skip: each control gets a little time before it counts as missing. */
const bar = async (/** @type {Page} */ page, /** @type {string} */ tag, /** @type {boolean} */ phone) => {
  const width = page.viewportSize()?.width ?? 0;
  check(await visible(page, '.hud-left [data-hud="money"]'), `${tag}: the money is on the stats tab (top left)`);
  check(await visible(page, '.hud-center .lvl'), `${tag}: the level is on the level tab (top centre)`);
  check(
    await visible(page, '.hud-right [aria-label="Menu"]'),
    `${tag}: the Menu button is on the clock tab (top right)`,
  );
  check(await visible(page, '.hud-right .speedctl .pp'), `${tag}: the pause button is on the clock tab`);
  check(
    (await page.locator('.hud-right .speedctl .k-seg button').count()) > 0,
    `${tag}: the speed steps are on the clock tab`,
  );
  check((await page.locator('.speedctl .zs').count()) === 0, `${tag}: there is no slow-motion button on the rail`);
  // the stats tab drops the power read-out at 66em (1056 px) or less: the Machine drawer shows the bill there
  check(
    (await visible(page, '.hud-left [data-hud="bill"]')) === width > 1056,
    `${tag}: the power read-out is on the stats tab only above 66em`,
  );
  for (const key of ['1', '2', '3', '4', '5']) {
    check(await visible(page, `.dockbar [data-key="${key}"]`), `${tag}: the dock has its button ${key}`);
  }
  for (const view of ['Room', 'Case', 'Board', 'Chip']) {
    check(
      (await page.locator('.hud-view .view-step', { hasText: view }).count()) === 1,
      `${tag}: the View ladder has the step ${view}`,
    );
  }
  check(
    phone
      ? (await page.locator('.hud-lens .lens-toggle').count()) === 1
      : (await page.locator('.hud-lens .lensbtn').count()) >= 3,
    `${tag}: the Overlay group has ${phone ? 'its one button' : 'Power, Airflow and Network'}`,
  );
};

/** Pause: a click on the button, then Space (PauseKey) both toggle it. */
const pause = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const label = async () => page.locator('.speedctl .pp').getAttribute('aria-label');
  const before = await label();
  await page.click('.speedctl .pp');
  await page.waitForTimeout(150);
  const after = await label();
  check(after !== before, `${tag}: the pause button toggles (${String(before)} -> ${String(after)})`);
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  check((await label()) === before, `${tag}: Space toggles the pause back (${String(await label())})`);
};

const speedOn = async (/** @type {Page} */ page) =>
  page.evaluate(() => document.querySelector('.speeds button.on')?.textContent.trim() ?? '');

/** A phone tap steps to the next speed. */
const speedTap = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const before = await speedOn(page);
  await page.locator('.speeds').click();
  await page.waitForTimeout(150);
  const after = await speedOn(page);
  check(
    before !== '' && after !== '' && before !== after,
    `${tag}: a tap on the speed steps to the next one (${before} -> ${after})`,
  );
};

/** The desktop rail runs the speed it is clicked on, and closes. */
const speedRail = async (/** @type {Page} */ page, /** @type {string} */ tag) => {
  const rail = page.locator('.speeds');
  await rail.hover();
  const buttons = rail.locator('button');
  const last = buttons.nth((await buttons.count()) - 1);
  const text = await last.textContent();
  const lastLabel = text.trim();
  await last.click();
  await page.waitForTimeout(150);
  check((await speedOn(page)) === lastLabel, `${tag}: the rail runs the speed clicked (${lastLabel})`);
  check((await page.locator('.speedctl.open').count()) === 0, `${tag}: picking a speed closes the rail`);
};

export async function hudScreen(
  /** @type {import('playwright-core').Browser} */ browser,
  /** @type {import('./menu-matrix-page.mjs').Viewport} */ vp,
) {
  const tag = `hud ${vp.name} ${vp.w}x${vp.h}`;
  const phone = vp.w <= 768; // (48em)
  const { ctx, page, errors } = await openAnyway(browser, vp);
  if (!(await gpuDraws(page, tag))) {
    await ctx.close();
    return;
  }
  await startCampaign(page, tag);
  await bar(page, tag, phone);
  await fits(page, tag);
  await page.screenshot({ path: `${outDir}/hud-${vp.name}-game.png` });
  await pause(page, tag);
  await (phone ? speedTap(page, tag) : speedRail(page, tag));
  await menu(page, vp);
  await lenses(page, vp, phone);
  await fits(page, `${tag} lens`);
  checkNoPageError(errors, tag);
  await ctx.close();
}
