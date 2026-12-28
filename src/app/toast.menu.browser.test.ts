// The toast stack never covers a row, a control or a title, on the in-game menus and the HUD (ticket #72; docs/UI.md "Notices, toasts and
// modals"). One game for all the tests, at the five sizes:
//   - the HUD, Paused, Settings, Controls and New game (opened in game): no toast box overlaps a menu row or button, or a HUD control;
//   - the feedback toast of Save now shows, covers no Paused row, and on a phone it sits under the HUD tab.
// Game toasts (log notes, tutorial notices) wait while a menu of the family is open (`toastsWait`): none is raised here.
// Gated: it runs only with T44_BROWSER=1.
import { describe, expect, it } from 'vitest';
import type { Page } from 'playwright-core';
import * as layoutRects from './layoutRects';
import * as harness from './layout.harness';
import { eachPausedScreen, openPaused, resume, saveNow } from './layout.paused';

/** Runs in the page: the boxes of the visible elements that match a selector. */
function boxesOf(sel: string): layoutRects.Box[] {
  return [...document.querySelectorAll(sel)]
    .filter((e) => {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility === 'visible' && r.width > 0 && r.height > 0;
    })
    .map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left, y: r.top, r: r.right, b: r.bottom };
    });
}

const TOASTS = '.toast, .toasts > *, .notice';
const MENU_ROWS = '.pl-menu .pl-row, .pl-menu button, .pl-menu [role="menuitem"], [aria-label="Controls"] button';
const HUD_CONTROLS = 'header.hud button, header.hud [role="tab"], .dockbar button, .hud-view button, .hud-lens button';

/** The toasts that cover a control of the given selector, as where they are. */
async function coveredBy(page: Page, controls: string): Promise<string[]> {
  const toasts = await page.evaluate(boxesOf, TOASTS);
  const rows = await page.evaluate(boxesOf, controls);
  expect(rows.length, `the screen has controls (${controls})`).toBeGreaterThan(0);
  return toasts
    .filter((t) => rows.some((r) => layoutRects.overlaps(t, r)))
    .map((t) => `toast at ${Math.round(t.x)},${Math.round(t.y)}`);
}

/** Whether the toast of Save now is off the screen, or, on a phone, not under the HUD tabs. */
function misplaced(toast: layoutRects.Box, tabs: layoutRects.Box[], vp: (typeof harness.FIVE)[number]): boolean {
  const under = vp.name === 'desktop' ? 0 : Math.max(...tabs.map((b) => b.b));
  return toast.y < under - 1 || layoutRects.outsideViewport(toast, vp);
}

describe.skipIf(!harness.GATE)('toasts never cover a row in the in-game menus or the HUD (ticket #72)', () => {
  const stage = harness.useStage();
  const { page, errors } = harness.sharedPage(async () => stage.openGame({ w: 1920, h: 1080 }));

  it.each(harness.FIVE)(
    '$w x $h: no toast covers a row of Paused, Settings, Controls or New game, or a HUD control',
    async (vp) => {
      const p = page();
      const hits: Record<string, string[]> = {};
      const note = async (screen: string, controls: string): Promise<void> => {
        hits[screen] = await coveredBy(p, controls);
      };
      await harness.resize(p, vp);
      await note('HUD', HUD_CONTROLS);
      await openPaused(p);
      await saveNow(p);
      await note('Paused (after Save now)', MENU_ROWS);
      const toasts = await p.evaluate(boxesOf, TOASTS);
      await eachPausedScreen(p, async (screen) => {
        await note(screen, MENU_ROWS);
      });
      await resume(p);

      const covered = Object.fromEntries(Object.entries(hits).filter(([, list]) => list.length > 0));
      expect(Object.keys(hits), 'every screen was looked at').toHaveLength(5);
      expect(covered, 'a toast covers a row or control, by screen').toStrictEqual({});
      expect(toasts.length, 'the Save now feedback toast shows').toBeGreaterThan(0);
      const tabs = await p.evaluate(boxesOf, '.hud-side');
      expect(
        toasts.filter((t) => misplaced(t, tabs, vp)),
        'on a phone the toast is under the HUD tab, and it is always on the screen',
      ).toStrictEqual([]);
      expect(errors(), 'page errors').toStrictEqual([]);
    },
    harness.OPEN_MS,
  );
});
