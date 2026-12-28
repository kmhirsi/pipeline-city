// The Shop as a centre window in the browser (ticket #73; docs/UI.md "Shell" and "Shop", ADR 0003). Gated: runs only with T44_BROWSER=1.
// One game for all the tests (layout.harness.ts `sharedPage`). Pictures are checked by eye (npm run shot), not here.
//   - the open Shop is a flat dark plate with no glass, radius or drop shadow; it and the shade over the 3D view are neutral, not navy;
//   - at the five sizes of #47 it stands in the middle, between the top tabs and the dock, and covers neither;
//   - at those sizes its controls are on screen, with no overlap, no cut text and no page scroll.
import { afterEach, describe, expect, it } from 'vitest';
import * as harness from './layout.harness';
import { screenProblems } from './layout.snapshot';
import { SHOP, closeWindow, lookProblems, openWindow, placeProblems } from './layout.windows';

describe.skipIf(!harness.GATE)('the Shop window in the browser (ticket #73)', () => {
  const stage = harness.useStage();
  const { page, errors } = harness.sharedPage(async () => stage.openGame({ w: 1920, h: 1080 }));

  afterEach(async () => {
    if ((await page().locator('.k-win-back').count()) > 0) {
      await closeWindow(page());
    }
  });

  it('1920 x 1080: a flat dark plate with no glass, radius or drop shadow, and no navy behind the 3D view', async () => {
    await harness.resize(page(), { w: 1920, h: 1080 });
    await openWindow(page(), SHOP);
    await expect(lookProblems(page(), SHOP)).resolves.toStrictEqual([]);
  });

  it.each(harness.FIVE)('$w x $h: the open Shop stands between the top tabs and the dock', async (vp) => {
    await harness.resize(page(), vp);
    await openWindow(page(), SHOP);
    await expect(placeProblems(page(), SHOP)).resolves.toStrictEqual([]);
  });

  it.each(harness.FIVE)(
    '$w x $h: the open Shop controls are on screen, with no overlap and no page scroll',
    async (vp) => {
      await harness.resize(page(), vp);
      await openWindow(page(), SHOP);
      await expect(page().locator('.k-win.shop button').count(), 'the Shop has controls').resolves.toBeGreaterThan(10);
      await expect(screenProblems(page())).resolves.toStrictEqual([]);
      expect(errors(), 'page errors').toStrictEqual([]);
    },
  );
});
