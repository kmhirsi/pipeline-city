import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import type { Snapshot } from '@/worker/game/game';
import { swapWords } from './swapWords';

const waits = (jobs: string[], writes = false): Snapshot =>
  snap({ pendingSwaps: [{ invId: 'x', target: 'cpu0', replacesId: null }], swapWait: { jobs, writes } });

describe('the line of a part that waits', () => {
  it('says nothing when no part waits', () => {
    expect(swapWords(snap(), false)).toBeNull();
  });

  it('says what it waits for, and what a swap now costs', () => {
    expect(swapWords(waits(['Sort a log']), false)).toMatchObject({
      head: 'Swapping after this job',
      now: 'Sort a log starts over',
    });
    expect(swapWords(waits(['A', 'B', 'C']), false)).toMatchObject({
      head: 'Swapping after these 3 jobs',
      now: '3 jobs start over',
    });
    expect(swapWords(waits([], true), false)).toMatchObject({
      head: 'Swapping after this write',
      now: 'the drive is checked at the start',
    });
  });

  it('has nothing to press while the machine is off for the change, and says why a paused one stays off', () => {
    const off = snap({ powered: false, startsIn: 2 });
    expect(swapWords(off, false)).toMatchObject({ head: 'Changing parts', now: null });
    expect(swapWords(off, true)?.text).toContain('when the clock runs');
  });
});

describe('the words of what waits', () => {
  it('name the move of the radiator, and count the changes that share the restart', () => {
    const one = waits(['A']),
      move = { invId: 'dev9', target: 'rad-top', replacesId: null, side: 'top' as const };
    expect(swapWords({ ...one, pendingSwaps: [move] }, false)?.text).toBe('The radiator moves to the top.');
    expect(swapWords({ ...one, pendingSwaps: [...one.pendingSwaps, move] }, false)?.text).toBe(
      '2 changes wait for one restart.',
    );
  });
});
