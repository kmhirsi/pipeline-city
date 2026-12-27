import { describe, expect, it } from 'vitest';
import { AIR_MAX_W, Climate, HELD_W, stepClimate } from './climate';

function run(c: Climate, heatW: number, ticks: number): Climate {
  for (let t = 0; t < ticks; t++) {
    stepClimate(c, heatW, c.airCon !== null);
  }
  return c;
}

const withAir = (targetC: number): Climate => {
  const c = new Climate();
  c.airCon = { on: true, targetC, circuit: 'room', coolingW: 0, drawW: 0 };
  return c;
};

describe('the air of the room', () => {
  it('stays at exactly 25 up to the heat that the building holds', () => {
    for (const heat of [0, 100, 600, 1200, HELD_W - 1]) {
      expect(run(new Climate(), heat, 2000).airC).toBe(25);
    }
  });

  it('gets hot over that, slowly, and settles', () => {
    const c = run(new Climate(), 2500, 60);
    expect(c.airC).toBeGreaterThan(25);
    expect(c.airC).toBeLessThan(26);
    run(c, 2500, 60_000);
    expect(c.airC).toBeCloseTo(25 + (2500 - HELD_W) / 70, 1);
  });

  it('comes back to exactly 25 when the heat is gone', () => {
    const c = run(new Climate(), 3000, 5000);
    expect(run(c, 200, 5000).airC).toBe(25);
  });

  it('holds the target of the air conditioner, for about 1 W in 3.7 W', () => {
    const c = run(withAir(25), 2500, 5000);
    expect(c.airC).toBeCloseTo(25, 1);
    expect(c.airCon?.coolingW).toBeCloseTo(2500 - HELD_W, -1);
    expect(c.airCon?.drawW).toBeCloseTo(20 + (2500 - HELD_W) / 3.7, 0);
  });

  it('pays for a target under 25 with the heat that the building took for nothing', () => {
    const cool = run(withAir(22), 1500, 8000);
    const normal = run(withAir(25), 1500, 8000);
    expect(cool.airC).toBeCloseTo(22, 1);
    expect(normal.airCon?.drawW).toBeLessThan(50);
    expect(cool.airCon?.drawW).toBeGreaterThan(300);
  });

  it('loses to more heat than the unit can move', () => {
    const c = run(withAir(20), 8000, 20_000);
    expect(c.airCon?.coolingW).toBe(AIR_MAX_W);
    expect(c.airC).toBeGreaterThan(30);
  });
});
