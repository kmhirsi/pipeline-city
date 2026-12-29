import { describe, expect, it } from 'vitest';
import { campaign, market, plan, type } from '../ui/testkit';
import { bestCampaign, roomOf, verdictOf, worstCampaign } from './verdict';

/** The campaign to stop, when the shop would earn this much more without it. */
function toStop(gain: number): ReturnType<typeof worstCampaign> {
  const t = type({ stop: plan({ gain }) });
  return worstCampaign(market([t], [campaign()]));
}

describe('the word for a forecast', () => {
  it.each([
    [{ gain: 20 }, 'pays'],
    [{ gain: 4 }, 'unsure'],
    [{ gain: -4 }, 'unsure'],
    [{ gain: -20 }, 'loses'],
    [{ gain: null }, 'unknown'],
  ] as const)('%o is "%s"', (over, word) => {
    expect(verdictOf({ can: 1 }, plan(over))).toBe(word);
  });

  it('work that no machine can run is never advised', () => {
    expect(verdictOf({ can: 0 }, plan())).toBe('cannot');
  });

  it('the machines have time, are nearly full, or turn clients away', () => {
    const plans = [plan(), plan({ busy: 0.96 }), plan({ busy: 0.97, away: 0.2 })];
    expect(plans.map((p) => roomOf(p))).toStrictEqual(['free', 'nearly', 'none']);
  });
});

describe('the campaign to advise', () => {
  const loses = [plan({ gain: -20 })];

  it('is the one that brings the most, of those that likely pay', () => {
    const web = type({ id: 'web', campaigns: [plan({ gain: 8 }), plan({ budget: 2, gain: 12 })] });
    const m = market([type({ campaigns: loses }), web]);
    expect(bestCampaign(m)).toMatchObject({ type: { id: 'web' }, plan: { budget: 2 } });
    const bad = market([type({ campaigns: loses })]);
    expect(bestCampaign(bad)).toBeNull();
  });

  it('is to stop one, only when the shop likely earns more without it', () => {
    expect(toStop(20)).toMatchObject({ id: 1, loses: 20 });
    expect(toStop(3)).toBeNull();
    expect(toStop(-20)).toBeNull();
  });
});
