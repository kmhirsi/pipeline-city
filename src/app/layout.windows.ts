// The centre windows of the game (docs/UI.md "Shell": the Shop, the Jobs, the Almanac) for the gated tests: open one from the dock, read
// where it stands and how it looks. Not a test file; layout.harness.ts has the pages.
import type { Page } from 'playwright-core';
import * as layoutRects from './layoutRects';
import { settled } from './layout.harness';

/** A centre window: its button on the dock (`data-hud`) and its panel. */
export interface Win {
  readonly dock: string;
  readonly panel: string;
}
export const SHOP: Win = { dock: 'shop', panel: '.k-win.shop' };
export const JOBS: Win = { dock: 'joblog', panel: '.k-win.joblog' };
export const ALMANAC: Win = { dock: 'almanac', panel: '.k-win.almanac' };

/** Opens a window from the dock, and waits until it stands still. */
export async function openWindow(page: Page, win: Win): Promise<void> {
  await page.click(`[data-hud="${win.dock}"]`);
  await page.waitForSelector(win.panel);
  await settled(page);
}

/** Closes the open window with Esc. */
export async function closeWindow(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.waitForSelector('.k-win-back', { state: 'detached' });
}

interface Place {
  win: layoutRects.Box | null;
  /** The parts of the HUD that stay lit and in reach beside an open window. */
  hud: { name: string; box: layoutRects.Box }[];
  /** The parts of the window's head, left to right. */
  head: { name: string; box: layoutRects.Box }[];
}

/** Runs in the page (serialised, so it takes no outside names). */
function placeOf(panel: string): Place {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets `placeOf` alone, so its helpers stay inside it
  const boxes = (sel: string): { name: string; box: layoutRects.Box }[] =>
    [...document.querySelectorAll(sel)]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return getComputedStyle(e).visibility === 'visible' && r.width > 0 && r.height > 0;
      })
      .map((e) => {
        const r = e.getBoundingClientRect();
        const name = (e.getAttribute('class') ?? e.tagName).split(' ')[0] ?? '';
        return { name, box: { x: r.left, y: r.top, r: r.right, b: r.bottom } };
      });
  // (what the title and the line under it say counts, not their box: a text can stick out of it)
  const words = [...document.querySelectorAll(`${panel} .k-head :is(.k-title, .k-sub)`)].map((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect();
    return { name: e.className, box: { x: r.left, y: r.top, r: r.right, b: r.bottom } };
  });
  return {
    win: boxes(panel)[0]?.box ?? null,
    hud: boxes('.hud-side, .hud-center, .dockbar, .hud-view, .hud-lens'),
    head: [...words, ...boxes(`${panel} .k-head > :not(.k-head-text)`)],
  };
}

/** What is wrong with the place of an open window: off the middle, over a part of the HUD, past the screen, or a head whose parts collide. */
export async function placeProblems(page: Page, win: Win): Promise<string[]> {
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const place = await page.evaluate(placeOf, win.panel);
  if (place.win === null) {
    return ['the window is not on the screen'];
  }
  const head = place.head.flatMap((a, i) =>
    place.head
      .slice(i + 1)
      .filter((b) => layoutRects.overlaps(a.box, b.box))
      .map((b) => `in the head, ${a.name} lies on ${b.name}`),
  );
  return [...layoutRects.windowProblems(place.win, { w: view.width, h: view.height }, place.hud), ...head];
}

/** The look of a window, read with getComputedStyle. */
interface Look {
  /** Breaches of the skin's flat rules, by layer. */
  breaches: string[];
  /** The plate behind the window's content, and the shade over the scene: [r, g, b, alpha 0 to 255]. */
  plate: number[];
  shade: number[];
}

/** Runs in the page (serialised, so it takes no outside names). */
function lookOf(panel: string): Look {
  const win = document.querySelector(panel);
  const back = document.querySelector('.k-win-back');
  const g = document.createElement('canvas').getContext('2d');
  if (!win || !back || !g) {
    throw new Error('the window, its shade or a canvas is missing');
  }
  const fill = (colour: string): number[] => {
    g.clearRect(0, 0, 1, 1);
    g.fillStyle = colour;
    g.fillRect(0, 0, 1, 1);
    return [...g.getImageData(0, 0, 1, 1).data];
  };
  const layers: [string, CSSStyleDeclaration][] = [
    ['the window', getComputedStyle(win)],
    ['its plate', getComputedStyle(win, '::before')],
    ['the shade', getComputedStyle(back)],
  ];
  const breaches: string[] = [];
  for (const [name, cs] of layers) {
    const rules: [broken: boolean, what: string][] = [
      [cs.backdropFilter !== 'none', `glass ${cs.backdropFilter}`],
      [cs.textShadow !== 'none', `text shadow ${cs.textShadow}`],
      [cs.borderTopLeftRadius !== '0px', `radius ${cs.borderTopLeftRadius}`],
      // (the lit plate has a weak glow inside its frame; nothing is thrown on the scene)
      [
        cs.boxShadow !== 'none' && !cs.boxShadow.split(/,(?![^(]*\))/u).every((s) => s.includes('inset')),
        `drop shadow ${cs.boxShadow}`,
      ],
    ];
    breaches.push(...rules.filter(([broken]) => broken).map(([, what]) => `${name}: ${what}`));
  }
  const [, plate] = layers[1] ?? [];
  return {
    breaches,
    plate: fill(plate?.backgroundColor ?? ''),
    shade: fill(getComputedStyle(back).backgroundColor),
  };
}

/** How far the channels of a colour are apart: 0 for a grey, large for a navy. */
const tint = ([r = 0, g = 0, b = 0]: number[]): number => Math.max(r, g, b) - Math.min(r, g, b);

/** What is wrong with the look of an open window (docs/pipeline-city-nav-ui "Visual system"): flat plates, no glass, a neutral shade that dims. */
export async function lookProblems(page: Page, win: Win): Promise<string[]> {
  const { breaches, plate, shade } = await page.evaluate(lookOf, win.panel);
  const rules: [broken: boolean, what: string][] = [
    [(plate[3] ?? 0) < 230, `the plate lets the scene through (${plate.join(',')})`],
    [Math.max(...plate.slice(0, 3)) > 40, `the plate is not dark (${plate.join(',')})`],
    [tint(plate) > 8, `the plate is not neutral (${plate.join(',')})`],
    [(shade[3] ?? 0) < 100, `the scene is not dim (${shade.join(',')})`],
    [tint(shade) > 8, `the shade over the scene is not neutral (${shade.join(',')})`],
  ];
  return [...breaches, ...rules.filter(([broken]) => broken).map(([, what]) => what)];
}
