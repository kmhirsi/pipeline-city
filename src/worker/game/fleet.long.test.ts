// Long runs of two and four machines in one business: the rules that must hold on every tick (soak.testkit.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { ECONOMY } from '../../features/economy/sim/economy';
import * as soakKit from './soak.testkit';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

const TWO: soakKit.SoakOptions = { more: ['server'], ports: { web: 1, data: 1 }, seed: 5, ticks: 2400 };
const FOUR: soakKit.SoakOptions = {
  more: ['pc', 'server', 'server'],
  ports: { data: 1, web: 2, secure: 3 },
  seed: 9,
  ticks: 2400,
};

/** `isp2` and `router2` serve four transfers at once. */
const SLOTS = 4;

function expectRulesKept(r: soakKit.SoakResult): void {
  expect(r.broken).toStrictEqual([]);
  expect(r.slots).toBeLessThanOrEqual(SLOTS);
  expect(r.line).toBeLessThanOrEqual(1 + 1e-9);
  expect(r.together).toBeGreaterThan(0);
  expect(r.jobs).toBeGreaterThan(20);
}

describe('a fleet of machines over a long run', () => {
  it('two machines keep to the line, and the same seed gives the same run', () => {
    const a = soakKit.soak(TWO);
    expectRulesKept(a);
    expect(Math.min(...a.each)).toBeGreaterThan(0);
    expect(soakKit.soak(TWO)).toStrictEqual(a);
  });

  it('four machines keep to the line', () => {
    const a = soakKit.soak(FOUR);
    expectRulesKept(a);
    expect(a.each).toHaveLength(4);
  });
});
