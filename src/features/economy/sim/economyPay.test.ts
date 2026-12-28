import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { econ } from '@/worker/game/testkit';
import { ECONOMY, lateShare } from './economy';

/** What one log job pays that waited `share` of the way to its deadline, at this level. Over 75 ticks the speed part of the pay is at its lowest, so only lateness differs. */
function paidAfter(level: number, share: number): number {
  const g = new Game({ seed: 4, preassembled: true, startLevel: level, economy: econ() });
  const key = g.tray.waiting().find((k) => g.slaOf(k) === null);
  if (key === undefined) {
    throw new Error('no job without an SLA');
  }
  g.baseTick = key.arrival + Math.round((key.deadline - key.arrival) * share);
  return g.deliver(key, 'done');
}

describe('the pay of a late job', () => {
  it('is half up to level 5, nearly full at 6 and 7, then less until it is half again from level 10', () => {
    expect([1, 5, 6, 7, 8, 9, 10, 18].map((level) => lateShare(ECONOMY, level, false))).toStrictEqual([
      0.5, 0.5, 0.95, 0.95, 0.9, 0.75, 0.5, 0.5,
    ]);
  });

  it('is half in the sandbox and in a game with no first friends', () => {
    expect(lateShare(ECONOMY, 6, true)).toBe(0.5);
    expect(lateShare({ ...ECONOMY, friendlyLevel: 0 }, 1, false)).toBe(0.5);
  });

  it('reaches the money: a late job at level 5, 6, 8 and 10 against one just in time', () => {
    const ratios = [5, 6, 8, 10].map((level) => paidAfter(level, 1.2) / paidAfter(level, 0.95));
    expect(ratios.map((r) => Math.round(r * 20) / 20)).toStrictEqual([0.5, 0.95, 0.9, 0.5]);
  });
});
