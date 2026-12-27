import { describe, expect, it } from 'vitest';
import { airUnit, gainAt } from '@/features/site/sim/airUnits';
import { boilsAt, cycleOf } from './cycle';

describe('the refrigerant', () => {
  it('boils at the pressures of the tables', () => {
    const table = [
      [-20, 4.06],
      [0, 8.13],
      [25, 16.9],
      [40, 24.8],
    ] as const;
    for (const [c, bar] of table) {
      expect(Math.abs(boilsAt(c) / bar - 1)).toBeLessThan(0.01);
    }
  });

  it('is cold behind the valve and hot behind the compressor, and still while nothing runs', () => {
    const c = cycleOf({ load: 1, slow: false, roomC: 25 });
    expect(Math.min(...c.temps)).toBe(c.coldC);
    expect(Math.max(...c.temps)).toBe(c.temps[1]);
    expect(c.highBar / c.lowBar).toBeGreaterThan(2.5);
    const still = cycleOf({ load: 0, slow: false, roomC: 25 });
    expect(new Set(still.temps).size).toBe(1);
    expect(still.highBar).toBe(still.lowBar);
  });

  it('fits what the units take: a real one gets half to two thirds of what is possible at all', () => {
    for (const [id, load] of [
      ['aircon1', 1],
      ['aircon2', 0.3],
      ['aircon2', 1],
    ] as const) {
      const unit = airUnit(id),
        { coldC, warmC } = cycleOf({ load, slow: id === 'aircon2', roomC: 25 }),
        best = (coldC + 273.15) / (warmC - coldC),
        share = gainAt(unit, { movedW: load * unit.maxW, roomC: 25 }) / best;
      expect(share).toBeGreaterThan(0.45);
      expect(share).toBeLessThan(0.7);
    }
  });
});
