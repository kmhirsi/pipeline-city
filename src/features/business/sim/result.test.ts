import { expect, test } from 'vitest';
import { must } from '@/core/sim/must';
import { startCampaign } from './campaigns';
import { closeMinute } from './ledger';
import { resultOf } from './result';
import type { ResultSnap } from './snapTypes';
import { newState } from './state';

/** A shop that earns `was` for some minutes, then runs a Web campaign and earns `is`. */
function result(was: number, is: number, { minutes = 20, before = 20 } = {}): ResultSnap | null {
  const s = newState();
  const earn = (dollars: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      s.minute.income[0] = dollars + (i % 2);
      s.minute.done[0] = 2;
      closeMinute(s, 1);
    }
  };
  earn(was, before);
  startCampaign(s, { type: 'web', budget: 1 }, { tick: 600, norm: 20, money: 100, pay: 1 });
  earn(is, minutes);
  return resultOf(must(s.campaigns[0], 'campaign'));
}

test('it is the profit since the start against the minutes before it', () => {
  const r = must(result(20, 26), 'result');
  expect(r.total).toBeCloseTo(6 * 20, 6);
  expect(r).toMatchObject({ told: 'clear', minutes: 20, jobs: [0, 0], others: [2, 2] });
  expect(must(result(20, 14), 'result').total).toBeLessThan(0);
});

test('it says that it is too early, too close, or that nothing is known from before', () => {
  expect(result(20, 26, { minutes: 5 })?.told).toBe('early');
  expect(result(20, 20)?.told).toBe('close');
  expect(result(20, 26, { before: 2 })).toBeNull();
});
