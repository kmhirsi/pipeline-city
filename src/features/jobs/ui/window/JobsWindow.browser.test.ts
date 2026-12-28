// The Jobs window (the Log) in the browser (ticket #75; docs/UI.md "Shell" and "The Jobs window"). Gated: runs only with T44_BROWSER=1.
// At the five sizes of #47, opened from the dock, on its two pages (Now and History):
//   - no two controls overlap, no control is clipped or outside the window, no text is cut off, the page does not scroll, no page error;
//   - it stands in the middle, between the top tabs and the dock, and is a flat dark plate over a neutral shade.
import { afterEach, describe, expect, it } from 'vitest';
import * as harness from '@/app/layout.harness';
import { screenProblems } from '@/app/layout.snapshot';
import { JOBS, closeWindow, lookProblems, openWindow, placeProblems } from '@/app/layout.windows';

describe.skipIf(!harness.GATE)('the Jobs window in the browser (ticket #75)', () => {
  const stage = harness.useStage();
  const { page, errors } = harness.sharedPage(async () => stage.openGame({ w: 1920, h: 1080 }));

  afterEach(async () => {
    if ((await page().locator('.k-win-back').count()) > 0) {
      await closeWindow(page());
    }
  });

  it.each(harness.FIVE)('$w x $h: the Log fits, with no overlap or clipped control, and stands clear', async (vp) => {
    await harness.resize(page(), vp);
    await openWindow(page(), JOBS);
    const problems = [...(await screenProblems(page())), ...(await placeProblems(page(), JOBS))];
    await page().getByRole('tab', { name: 'History' }).click();
    const past = [...(await screenProblems(page())), ...(await placeProblems(page(), JOBS))];
    await page().getByRole('tab', { name: 'Now' }).click();
    expect({ now: problems, history: past }).toStrictEqual({ now: [], history: [] });
    expect(errors(), 'page errors').toStrictEqual([]);
  });

  it('1920 x 1080: a flat dark plate with no glass, radius or drop shadow, over a neutral shade', async () => {
    await harness.resize(page(), { w: 1920, h: 1080 });
    await openWindow(page(), JOBS);
    await expect(lookProblems(page(), JOBS)).resolves.toStrictEqual([]);
  });
});
