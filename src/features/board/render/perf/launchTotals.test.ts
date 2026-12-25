import { describe, expect, it } from 'vitest';
import { LaunchTotals } from './launchTotals';

type Launch = Parameters<LaunchTotals['take']>[0];

/** A card with 8 lanes in one SM: `cycles` of the launch gone, one instruction in each. */
const card = (launches: number, phase: 'in' | 'run', cycles: number): Launch => {
  const stats = { cycles, instructions: cycles, conflictCycles: cycles / 4, idleLaneSlots: cycles };
  return { launches, phase, lanes: 8, stats };
};

describe('LaunchTotals', () => {
  it('does not count what ran before the first look', () => {
    const t = new LaunchTotals();
    expect(t.take(card(3, 'run', 400))).toStrictEqual({ used: 0, slots: 0, conflicts: 0, cycles: 0 });
  });

  it('adds up two launches though the card starts its counters again', () => {
    const t = new LaunchTotals();
    t.take(card(1, 'run', 100));
    t.take(card(1, 'run', 140));
    t.take(card(2, 'in', 140)); // the counters are still those of the first launch
    expect(t.take(card(2, 'run', 60))).toStrictEqual({ used: 700, slots: 800, conflicts: 25, cycles: 100 });
  });

  it('starts from the counters it finds when the card lost its launches', () => {
    const t = new LaunchTotals();
    t.take(card(5, 'run', 100));
    expect(t.take(card(1, 'run', 80))).toStrictEqual({ used: 0, slots: 0, conflicts: 0, cycles: 0 });
  });
});
