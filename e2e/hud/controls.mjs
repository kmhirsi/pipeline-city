// HUD control checks for hud.e2e.mjs: the speed tap, the Overlay branch, pause and the Menu's hold.
/// <reference path="../browser.d.ts" />
import { check, succeeds } from '../lib/run.mjs';

/**
 * @typedef {import('./layout.mjs').Viewport} Viewport
 * @typedef {import('./layout.mjs').Geo} Geo
 * @typedef {import('playwright-core').Page} Page
 * @typedef {(name: string) => Promise<unknown>} Shot
 */

/** The speed labels the player reads (SPEEDS in worker/protocol.ts: 0.25x, 0.5x, 1x, 2x, 3x). */
const LABEL = { 1: '0.25x', 2: '0.5x', 4: '1x', 8: '2x', 12: '3x' };

/** @param {Page} p */
const speedNow = async (p) =>
  p.evaluate(async () => {
    const store = await import('/src/app/store.ts');
    return store.speed.value;
  });

/**
 * @param {Page} p
 * @param {number} n
 */
const setSpeedIn = async (p, n) =>
  p.evaluate(async (s) => {
    const store = await import('/src/app/store.ts');
    store.setSpeed(s);
  }, n);

/**
 * True when the HUD text holds `word`.
 * @param {Page} p
 * @param {string} word
 */
const hudHas = async (p, word) => {
  const text = await p.locator('header.hud').textContent();
  return (text ?? '').includes(word);
};

/**
 * Phone: a tap on the speed in the top tab steps to the next speed (1x to 2x, 3x wraps to 0.25x). A phone on its side shows
 * all five speeds: a tap sets the one it hits.
 * @param {Page} p
 * @param {Viewport} vp
 */
export async function checkSpeedTaps(p, vp) {
  const tapSpeed = async (/** @type {string} */ label) =>
    succeeds(
      p.locator('header.hud').getByRole('button', { name: label, exact: true }).first().click({ timeout: 3000 }),
    );
  await setSpeedIn(p, 4);
  await p.waitForTimeout(150);
  const wide = vp.wide === true;
  const tapped = await tapSpeed(wide ? LABEL[8] : LABEL[4]);
  await p.waitForTimeout(200);
  check(tapped && (await speedNow(p)) === 8, `${vp.tag}: a tap on ${wide ? '2x sets it' : 'the speed steps 1x to 2x'}`);
  await setSpeedIn(p, 12);
  await p.waitForTimeout(150);
  const tapped3 = await tapSpeed(wide ? LABEL[1] : LABEL[12]);
  await p.waitForTimeout(200);
  check(tapped3 && (await speedNow(p)) === 1, `${vp.tag}: a tap on ${wide ? '0.25x sets it' : '3x wraps to 0.25x'}`);
  await setSpeedIn(p, 4);
}

/**
 * Phone: the Overlay branch opens Power and Airflow above the dock. On its side the switches always show, so nothing opens.
 * @param {{ p: Page, vp: Viewport, geo: Geo, shot: Shot }} o
 */
export async function checkOverlays({ p, vp, geo, shot }) {
  const toggle = () => p.getByRole('button', { name: 'Overlays', exact: true }).first();
  const wide = vp.wide === true;
  const open = wide || (await succeeds(toggle().click({ timeout: 3000 })));
  await p.waitForTimeout(300);
  await shot('overlays');
  const floor = wide ? geo.H : (geo.dock?.y ?? geo.H * 0.8);
  const power = await p
    .getByRole('button', { name: 'Power overlay', exact: true })
    .first()
    .boundingBox()
    .catch(() => null);
  const air = await p
    .getByRole('button', { name: 'Airflow overlay', exact: true })
    .first()
    .boundingBox()
    .catch(() => null);
  check(
    open && power !== null && air !== null && power.y + power.height <= floor + 2 && air.y + air.height <= floor + 2,
    `${vp.tag}: ${wide ? 'the Power and Airflow switches show' : 'the Overlay branch opens Power and Airflow above the dock'}`,
  );
  // Close the branch with its own button: Esc would open the game menu here (MenuKeys).
  if (open && !wide) {
    await succeeds(toggle().click({ timeout: 3000 }));
  }
  await p.waitForTimeout(150);
}

/**
 * Space shows "Paused" and resumes; opening the Menu holds the clock ("Paused" on its rail) and closing it lets the clock run again.
 * @param {Page} p
 * @param {Viewport} vp
 * @param {Shot} shot
 */
export async function checkPauseAndMenu(p, vp, shot) {
  await setSpeedIn(p, 4);
  await p.waitForTimeout(150);
  await p.keyboard.press('Space');
  await p.waitForTimeout(300);
  check((await speedNow(p)) === 0 && (await hudHas(p, 'Paused')), `${vp.tag}: Space shows Paused`);
  await shot('paused');
  await p.keyboard.press('Space');
  await p.waitForTimeout(300);
  check((await speedNow(p)) > 0, `${vp.tag}: Space resumes the clock`);

  await p.getByRole('button', { name: 'Menu', exact: true }).click();
  await p.waitForTimeout(300);
  check(
    (await speedNow(p)) === 0 && (await hudHas(p, 'Paused')),
    `${vp.tag}: opening the Menu holds the clock and says Paused`,
  );
  await shot('menu');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  check(
    (await speedNow(p)) > 0 && !(await hudHas(p, 'Paused')),
    `${vp.tag}: closing the Menu lets the clock run again`,
  );
}
