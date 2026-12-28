// Ticket #46 (motion and reduced motion), criterion 3: the browser script runs once with reduced motion on and reports no error.
// Gated: it runs only with T44_BROWSER=1 (the same gate as errors.browser.test.ts), because it needs a dev server and Chrome.
// The context emulates `prefers-reduced-motion: reduce`. The run goes from the main menu through New game and Start to the first
// tutorial card. It checks that the reduced-motion tokens are on the page (--d-fast is 0ms), and that no page error and no console error
// was reported on the way.
import { describe, expect, it } from 'vitest';
import * as harness from './layout.harness';

describe.skipIf(!harness.GATE)('motion with reduced motion on, in the browser (ticket #46)', () => {
  const stage = harness.useStage();

  it(
    'the script runs once with reduced motion on: the menu, New game, Start, the first tutorial card; no page error',
    async () => {
      const opened = await stage.open({ w: 1280, h: 720, context: { reducedMotion: 'reduce' } });
      const { page } = opened;
      await harness.told(opened, async () => {
        // The emulation reaches the page: the media query matches, and the duration tokens are zeroed.
        await expect(
          page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
          'the page sees reduced motion',
        ).resolves.toBe(true);
        await expect(
          page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--d-fast').trim()),
          'the duration token is zeroed',
        ).resolves.toBe('0ms');
        await harness.startGame(page);
      });
      expect(
        [...opened.errors, ...opened.logged],
        'no page error or console error with reduced motion on',
      ).toStrictEqual([]);
    },
    harness.OPEN_MS,
  );
});
