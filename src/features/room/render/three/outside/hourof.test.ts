import { describe, expect, it } from 'vitest';
import { hourOf, lightsAt, smooth } from './hourof';

/** A linear colour's light. */
const lum = (c: { r: number; g: number; b: number }): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('the hour out of the window', () => {
  it('smooth goes from 0 to 1 between its two ends, and holds outside them', () => {
    expect(smooth(2, 4, 1)).toBe(0);
    expect(smooth(2, 4, 5)).toBe(1);
    expect(smooth(2, 4, 3)).toBeCloseTo(0.5, 6);
  });

  it('noon: a high sun, a nearly white light, a blue sky with its full clouds', () => {
    const h = hourOf(12.5);
    expect(h.gold).toBeLessThan(0.05);
    expect(h.dusk).toBe(0);
    expect(h.sunCol.b).toBeGreaterThan(0.7);
    expect(h.top.b).toBeGreaterThan(h.top.r * 3);
    expect(h.clouds).toBeGreaterThan(0.7);
  });

  it('the afternoon keeps its blue sky until the sun is low', () => {
    const h = hourOf(17);
    expect(h.top.b).toBeGreaterThan(h.top.r * 2);
    expect(h.hor.b).toBeGreaterThan(h.hor.r);
    const later = hourOf(17.5);
    expect(later.top.b).toBeGreaterThan(later.top.r * 2);
    expect(later.mid.b).toBeGreaterThan(later.mid.r);
  });

  it('the low sun keeps a blue band over its gold horizon, at dusk and at dawn', () => {
    for (const hour of [6.5, 7, 18.25, 18.75, 19.25]) {
      const h = hourOf(hour);
      expect(h.mid.b, `hour ${hour}`).toBeGreaterThan(h.mid.r * 1.3);
      expect(h.top.b, `hour ${hour}`).toBeGreaterThan(h.top.r * 2);
      expect(h.hor.r, `hour ${hour}`).toBeGreaterThan(h.hor.b);
    }
  });

  it('the gold hour: a low gold sun, a warm horizon far brighter than the sky overhead, fewer clouds', () => {
    const h = hourOf(18.67);
    expect(h.gold).toBeGreaterThan(0.9);
    expect(h.dusk).toBe(0);
    expect(h.sunCol.r).toBeGreaterThan(h.sunCol.g * 1.3);
    expect(h.sunCol.g).toBeGreaterThan(h.sunCol.b * 1.5);
    expect(h.hor.r).toBeGreaterThan(h.hor.b * 2);
    expect(lum(h.hor)).toBeGreaterThan(lum(h.top) * 2.5);
    expect(h.clouds).toBeLessThan(0.5);
  });

  it('dawn is softer than the evening: its sun is a peach, not a red', () => {
    const dawn = hourOf(6.5),
      late = hourOf(20);
    expect(dawn.sunCol.g).toBeGreaterThan(late.sunCol.g);
    expect(dawn.sunCol.b).toBeGreaterThan(late.sunCol.b);
  });

  it('the ember hour is the sunset and the sunrise only', () => {
    expect(hourOf(19.9).dusk).toBeGreaterThan(0.8);
    expect(hourOf(5.6).dusk).toBeGreaterThan(0.8);
    expect(hourOf(14).dusk).toBe(0);
    expect(hourOf(23).dusk).toBe(0);
  });

  it('night: a navy sky that is dark and never black', () => {
    const h = hourOf(23);
    expect(h.night).toBe(1);
    expect(h.top.b).toBeGreaterThan(h.top.r * 3);
    expect(h.hor.b).toBeGreaterThan(h.hor.r * 3);
    expect(lum(h.hor)).toBeLessThan(0.03);
    expect(lum(h.top)).toBeGreaterThan(0.003);
  });

  it("the city's lights are off by day, on at night, and come on as the sun sets", () => {
    expect(lightsAt(12)).toBe(0);
    expect(lightsAt(18.67)).toBe(0);
    expect(lightsAt(6.75)).toBe(0);
    expect(lightsAt(6.25)).toBeGreaterThan(0.1);
    expect(lightsAt(22.25)).toBe(1);
    expect(lightsAt(3)).toBe(1);
    expect(lightsAt(19.6)).toBeGreaterThan(0);
    expect(lightsAt(19.6)).toBeLessThan(1);
  });

  it('every number of every hour is finite', () => {
    for (let hour = 0; hour < 24; hour += 0.25) {
      const h = hourOf(hour);
      for (const v of [h.day, h.night, h.dusk, h.duskK, h.gone, h.gold, h.low, h.up, h.clouds, ...h.sd, ...h.sky]) {
        expect(Number.isFinite(v), `hour ${hour}`).toBe(true);
      }
      for (const c of [h.hor, h.mid, h.top, h.sunCol]) {
        expect(Math.min(c.r, c.g, c.b), `hour ${hour}`).toBeGreaterThanOrEqual(0);
      }
      expect(h.clouds).toBeGreaterThan(0.3);
      expect(h.clouds).toBeLessThanOrEqual(0.75);
    }
  });
});
