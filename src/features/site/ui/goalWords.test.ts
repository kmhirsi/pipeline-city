// What the Room power window says about the last goal.

import { describe, expect, it } from 'vitest';
import type { SnapCircuit, SnapPower } from '../sim/snapTypes';
import { goalState, percentOf } from './goalWords';

const circuit = (id: SnapCircuit['id'], watts: number, owned = true): SnapCircuit => ({
  id,
  name: id === 'room' ? 'Room circuit' : 'Wall circuit',
  amps: 10,
  ratedW: 2300,
  continuousW: 1840,
  owned,
  closed: true,
  warm: false,
  strain: 0,
  watts,
  tripIn: null,
  latchIn: 0,
  loads: [],
});
const say = (now: Partial<NonNullable<SnapPower['full']>>, ...circuits: SnapCircuit[]): string => {
  const full = { part: 0.18, needs: 'more' as const, minutes: 5, goalMinutes: 5, at: null, ...now },
    power: SnapPower = { cut: false, circuits, batteries: [], strips: {}, full };
  return goalState(power, full);
};
const BOTH = [circuit('room', 1700), circuit('rack', 700)];

describe('the last goal in words', () => {
  it('names the wall circuit, then the free power, then the time and the profit', () => {
    expect(say({}, circuit('room', 1600), circuit('rack', 0, false))).toContain(
      'The wall circuit in the shop is the next step',
    );
    expect(say({}, ...BOTH)).toContain('still free: 140 W on the room circuit and 1,140 W on the wall circuit.');
    expect(say({ needs: 'hold' }, ...BOTH)).toBe('Your room is running at its best. Keep it up.');
    expect(say({ needs: 'profit', minutes: 2 }, ...BOTH)).toContain(
      'the last 5 minutes must bring a profit: 2 did so far',
    );
  });

  it('shows the way to 100 % after the end only, and stops there', () => {
    expect(say({}, ...BOTH)).not.toContain('%');
    expect(say({ at: 9 }, ...BOTH)).toContain('is 100 %. How far can you go?');
    expect(say({ at: 9, part: 1.04 }, ...BOTH)).toContain('Nobody can get more');
    expect([0.523, 0.999, 1.04].map((part) => percentOf(part))).toStrictEqual([52, 99, 100]);
  });
});
