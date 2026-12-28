// The Almanac as a centre window in the browser (ticket #74; docs/UI.md "Shell", ADR 0003). At the five sizes of #47:
//   - the open window stands in the middle, between the top tabs and the dock, covers neither, and the parts of its head do not collide;
//   - no two controls overlap, no control is cut off or outside the screen, no text is cut off, the page does not scroll;
//   - at 1920 x 1080 it is a flat dark plate with no glass, radius or drop shadow, over a neutral shade;
//   - it opens from the dock, and its Close control and Esc close it.
// Gated: runs only with T44_BROWSER=1. One game for all the tests (layout.harness.ts `sharedPage`).
import { afterEach, describe, expect, it } from 'vitest';
import * as harness from './layout.harness';
import { screenProblems } from './layout.snapshot';
import { ALMANAC, closeWindow, lookProblems, openWindow, placeProblems } from './layout.windows';

describe.skipIf(!harness.GATE)('the Almanac window in the browser (ticket #74)', () => {
  const stage = harness.useStage();
  const { page, errors } = harness.sharedPage(async () => stage.openGame({ w: 1920, h: 1080 }));

  afterEach(async () => {
    if ((await page().locator('.k-win-back').count()) > 0) {
      await closeWindow(page());
    }
  });

  it.each(harness.FIVE)('$w x $h: the open Almanac stands between the top tabs and the dock', async (vp) => {
    await harness.resize(page(), vp);
    await openWindow(page(), ALMANAC);
    await expect(placeProblems(page(), ALMANAC)).resolves.toStrictEqual([]);
  });

  it.each(harness.FIVE)('$w x $h: no overlapping or clipped control in the Almanac', async (vp) => {
    await harness.resize(page(), vp);
    await openWindow(page(), ALMANAC);
    await expect(page().locator('.almanac button').count(), 'the Almanac has controls').resolves.toBeGreaterThan(3);
    await expect(screenProblems(page())).resolves.toStrictEqual([]);
    expect(errors(), 'page errors').toStrictEqual([]);
  });

  it('1920 x 1080: a flat dark plate with no glass, radius or drop shadow, over a neutral shade', async () => {
    await harness.resize(page(), { w: 1920, h: 1080 });
    await openWindow(page(), ALMANAC);
    await expect(lookProblems(page(), ALMANAC)).resolves.toStrictEqual([]);
  });

  it('1920 x 1080: the Almanac opens from the dock and closes with its Close control', async () => {
    await harness.resize(page(), { w: 1920, h: 1080 });
    await openWindow(page(), ALMANAC);
    await page().click('.almanac .k-head .close');
    await page().waitForSelector('.almanac', { state: 'detached' });
    await expect(page().locator('.k-win-back').count(), 'the shade goes too').resolves.toBe(0);
  });
});
