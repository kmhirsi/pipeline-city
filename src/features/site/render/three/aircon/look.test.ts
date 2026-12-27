import { describe, expect, it } from 'vitest';
import { roomAccount } from '@/core/ui/testdata.fleet';
import type { SnapAirCon } from '@/features/site/sim/snapTypes';
import { blows, lookOf } from './look';

const AIR: SnapAirCon = {
  model: 'aircon1',
  name: '',
  on: true,
  live: true,
  targetC: 25,
  circuit: 'room',
  coolingW: 1750,
  drawW: 493,
  maxW: 3500,
  gain: 3.7,
};
const look = (over: Partial<SnapAirCon>, airC = 25) =>
  lookOf({ ...roomAccount().climate, airC, airCon: { ...AIR, ...over } });

describe('the look of the air conditioner', () => {
  it.each([
    [{}, 25, 'on'],
    [{ coolingW: 0 }, 25, 'idle'],
    [{ coolingW: 3500 }, 31, 'limit'],
    [{ coolingW: 3500 }, 25.4, 'on'],
    [{ on: false, coolingW: 0 }, 25, 'off'],
    [{ live: false, coolingW: 0 }, 25, 'dead'],
  ] as const)('%o at %s °C: %s', (over, airC, mode) => {
    expect(look(over, airC).mode).toBe(mode);
  });

  it('blows by the share of its limit that it moves', () => {
    expect(look({}).load).toBeCloseTo(0.5, 5);
    expect([blows(look({ on: false })), blows(look({ coolingW: 0 }))]).toStrictEqual([false, true]);
  });
});
