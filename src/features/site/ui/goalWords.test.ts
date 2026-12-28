// What the Room power window says about the last goal.

import { describe, expect, it } from 'vitest';
import type { SnapCircuit, SnapPower } from '../sim/snapTypes';
import { goalState } from './goalWords';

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
const say = (now: { meanW: number; minutes: number; at?: number }, ...circuits: SnapCircuit[]): string => {
  const full = { goalW: 3000, goalMinutes: 5, at: null, ...now },
    power: SnapPower = { cut: false, circuits, batteries: [], strips: {}, full };
  return goalState(power, full);
};

describe('what is missing until the room is full', () => {
  it('names the wall circuit, then the free power, then the profit', () => {
    expect(say({ meanW: 1600, minutes: 5 }, circuit('room', 1600), circuit('rack', 0, false))).toContain(
      'The wall circuit in the shop is the next step',
    );
    expect(say({ meanW: 2400, minutes: 5 }, circuit('room', 1700), circuit('rack', 700))).toContain(
      '140 W on the room circuit and 1,140 W on the wall circuit is still free',
    );
    expect(say({ meanW: 3010, minutes: 2 }, circuit('room', 1700), circuit('rack', 1310))).toContain(
      'the last 5 minutes must bring a profit: 2 did so far',
    );
    expect(say({ meanW: 100, minutes: 0, at: 9 }, circuit('room', 100), circuit('rack', 0))).toContain(
      'The game goes on',
    );
  });
});
