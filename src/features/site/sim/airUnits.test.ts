import { describe, expect, it } from 'vitest';
import { AIR_UNITS, airUnit, gainAt } from './airUnits';
import { costOf } from './climate';
import type { AirCon } from './types';

/** What the two circuits of the room carry all day (W). */
const WALL_W = 3680;

/** The most that the machines can take in a full room: the unit takes its own part of the same circuits. */
function machinesW(model: AirCon['model'], targetC: number): number {
  let w = 0;
  while (w < WALL_W) {
    const { drawW, holds } = costOf(model, targetC, w + 1);
    if (!holds || w + 1 + drawW > WALL_W) {
      break;
    }
    w += 1;
  }
  return w;
}

/** The watts for machines that the dear unit gives over the plain one. */
const freed = (c: number): number => machinesW('aircon2', c) - machinesW('aircon1', c);

describe('the air conditioners', () => {
  it('get dearer and better: the inverter frees the power of about one server in a full room', () => {
    expect(freed(25)).toBeGreaterThan(150);
    const [split = 0, inverter = 0] = AIR_UNITS.map((u) => u.price);
    expect(inverter).toBeGreaterThan(split);
  });

  it('let the target decide as much as the unit: a cold room costs more than a server', () => {
    for (const { id } of AIR_UNITS) {
      expect(machinesW(id, 28)).toBeGreaterThan(machinesW(id, 25) + 40);
      expect(machinesW(id, 25)).toBeGreaterThan(machinesW(id, 21) + 150);
    }
    // For nothing, a warmer room gives a part of what the dear unit gives; in a cold room the dear unit gives the most.
    expect(freed(21)).toBeGreaterThan(freed(28));
  });

  it('moves the most heat for a watt at a low load and in a warm room', () => {
    const inverter = airUnit('aircon2');
    const at = (movedW: number, roomC = 25): number => gainAt(inverter, { movedW, roomC });
    expect([at(1000), at(inverter.maxW)]).toStrictEqual([8.5, 4]);
    expect(at(2800)).toBeCloseTo(6.25, 5);
    expect(at(1000, 28)).toBeCloseTo(8.5 * 1.09, 5);
    expect(gainAt(airUnit('aircon1'), { movedW: 500, roomC: 20 })).toBeCloseTo(3.7 * 0.85, 5);
  });
});
