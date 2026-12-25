import { describe, expect, it } from 'vitest';
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { RAIL_FADE_MS, railLight } from './railsight';

describe('the light of the power rails', () => {
  it.each([
    ['airflow', airflowLens],
    ['network', networkLens],
    ['performance', performanceLens],
  ])('stays out in the %s view, and with no view on', (_name, lens) => {
    expect([railLight(0), railLight(10_000)]).toStrictEqual([0, 0]);
    lens.value = true;
    expect([railLight(10_000), railLight(20_000)]).toStrictEqual([0, 0]);
    lens.value = false;
  });
  it('fades in and out with the power view, and turns round in the middle', () => {
    powerLens.value = true;
    expect(railLight(30_000)).toBe(0);
    expect(railLight(30_000 + RAIL_FADE_MS / 2)).toBeCloseTo(0.5);
    powerLens.value = false;
    expect(railLight(30_000 + RAIL_FADE_MS / 2)).toBeCloseTo(0.5);
    expect(railLight(30_000 + 2 * RAIL_FADE_MS)).toBe(0);
    powerLens.value = true;
    railLight(40_000);
    expect(railLight(40_000 + RAIL_FADE_MS)).toBe(1);
  });
});
