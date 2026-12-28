// What the page shows, read in one go for the pure rules of layoutRects.ts: each control with its box, the pairs of controls whose boxes meet
// but whose shapes do not, the texts and lists that are cut off, and the size of the page. Not a test file; layout.harness.ts has the pages.
import type { Page } from 'playwright-core';
import * as layoutRects from './layoutRects';
import { settled } from './layout.harness';

interface Snap {
  controls: layoutRects.Control[];
  /** Pairs of ids: the boxes meet, and no point of the screen belongs to both (the arrows of the view ladder lock into each other). */
  apart: [number, number][];
  /** The elements whose content is cut off with no scroll bar. */
  cut: string[];
  sw: number;
  sh: number;
}

/** Runs in the page (serialised, so it takes no outside names). */
// oxlint-disable-next-line max-lines-per-function -- the page gets `snapshot` alone, so every step of it stays inside
function snapshot(): Snap {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets `snapshot` alone, so its helpers stay inside it
  const box = (e: Element): layoutRects.Box => {
    const r = e.getBoundingClientRect();
    return { x: r.left, y: r.top, r: r.right, b: r.bottom };
  };
  const visible = [...document.querySelectorAll('button, [role="tab"], input, select, textarea, a[href]')].filter(
    (e) => {
      if (e.closest('[inert], [aria-hidden="true"]')) {
        return false;
      }
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility === 'visible' && r.width > 0 && r.height > 0;
    },
  );
  // An open dialog (aria-modal) sits over a scrim: the controls behind it are covered on purpose, so only the dialog's controls are checked.
  const modal = document.querySelector('[aria-modal="true"]');
  const checked = modal ? visible.filter((e) => modal.contains(e)) : visible;
  const ids = new Map(checked.map((e, i) => [e, i]));
  const controls = checked.map((e, i) => {
    const ancestors: number[] = [];
    const clips: { box: layoutRects.Box; scrolls: boolean }[] = [];
    let scrollerAbove = false;
    for (let a = e.parentElement; a; a = a.parentElement) {
      const id = ids.get(a);
      if (id !== undefined) {
        ancestors.push(id);
      }
      const cs = getComputedStyle(a);
      const axes = [cs.overflowX, cs.overflowY];
      // the clips above a scrolling ancestor cut its box, not its content: the control scrolls within it
      if (scrollerAbove || !axes.some((v) => v !== 'visible')) {
        continue;
      }
      const scrolls = axes.some((v) => v === 'auto' || v === 'scroll');
      clips.push({ box: box(a), scrolls });
      if (scrolls) {
        scrollerAbove = true;
      }
    }
    // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- innerText is the visible label; textContent has the hidden text too
    const visibleText = e instanceof HTMLElement ? e.innerText : '';
    const text = (
      visibleText.trim() === '' ? (e.getAttribute('aria-label') ?? e.getAttribute('title') ?? '') : visibleText
    )
      .trim()
      .replaceAll(/\s+/gu, ' ')
      .slice(0, 32);
    return { id: i, label: text === '' ? e.tagName.toLowerCase() : text, box: box(e), ancestors, clips };
  });

  /** Whether a point of the screen belongs to both controls: the browser's own hit test, which knows a cut shape. */
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- as above
  const share = (a: Element, c: Element, m: layoutRects.Box): boolean => {
    const dx = Math.max(1, (m.r - m.x) / 24);
    const dy = Math.max(1, (m.b - m.y) / 24);
    for (let y = m.y + 0.5; y < m.b; y += dy) {
      for (let x = m.x + 0.5; x < m.r; x += dx) {
        const at = document.elementsFromPoint(x, y);
        if (at.some((e) => a.contains(e)) && at.some((e) => c.contains(e))) {
          return true;
        }
      }
    }
    return false;
  };
  const apart: [number, number][] = [];
  for (const [i, a] of checked.entries()) {
    for (const [j, c] of checked.entries()) {
      const p = box(a);
      const q = box(c);
      const m = { x: Math.max(p.x, q.x), y: Math.max(p.y, q.y), r: Math.min(p.r, q.r), b: Math.min(p.b, q.b) };
      const seen = [a, c].every((e) => getComputedStyle(e).pointerEvents !== 'none');
      const cutShape = [a, c].every((e) => getComputedStyle(e).clipPath !== 'none');
      if (j > i && m.r > m.x && m.b > m.y && seen && cutShape && !share(a, c, m)) {
        apart.push([i, j]);
      }
    }
  }

  const cut: string[] = [];
  for (const e of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(e);
    // (a 1 px box is a visually hidden helper, such as .sr-only: its text is cut on purpose)
    if (
      cs.display === 'none' ||
      (cs.overflowY !== 'hidden' && cs.overflowY !== 'clip') ||
      e.clientHeight <= 1 ||
      e.clientWidth <= 1
    ) {
      continue;
    }
    if (e.scrollHeight > e.clientHeight + 1) {
      const [first = ''] = (e.getAttribute('class') ?? '').split(' ');
      cut.push(`${e.tagName.toLowerCase()}.${first === '' ? '-' : first}`);
    }
  }
  return {
    controls,
    apart,
    cut,
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
  };
}

/** What is wrong on the screen now: controls that overlap, are outside the window or cut off, a page that scrolls, and content that is cut off. */
export async function screenProblems(page: Page): Promise<string[]> {
  await settled(page);
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const vp = { w: view.width, h: view.height };
  const snap = await page.evaluate(snapshot);
  const page0 = { w: snap.sw, h: snap.sh };
  return [
    ...layoutRects.overlappingControls(snap.controls, snap.apart).map(([a, b]) => `"${a}" overlaps "${b}"`),
    ...snap.controls.flatMap((c) => layoutRects.controlProblems(c, vp.w, vp.h)),
    ...(layoutRects.pageOverflows(page0, vp)
      ? [`the page scrolls (${snap.sw} x ${snap.sh} in ${vp.w} x ${vp.h})`]
      : []),
    ...snap.cut.map((l) => `${l} cuts off its content with no scroll`),
  ];
}
