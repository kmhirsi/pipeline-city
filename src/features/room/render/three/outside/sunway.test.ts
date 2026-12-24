import { describe, expect, it } from 'vitest';
import { VIEW_TURN } from './planview';
import { SHADOW_AT, sunInSky, sunOutside } from './sunway';

/** The way the window looks, on the ground (north is -z, east +x). */
const LOOK: [number, number] = [Math.sin(VIEW_TURN), -Math.cos(VIEW_TURN)];

/** The angle from the window's way to the sun's, on the ground (degrees; under 0: the sun is to the left). */
function side(d: readonly [number, number, number]): number {
  const dot = d[0] * LOOK[0] + d[2] * LOOK[1],
    cross = LOOK[0] * d[2] - LOOK[1] * d[0];
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

describe('the sun over the city', () => {
  it('is a direction of length 1 at every hour, in the sky and on the town', () => {
    for (let hour = 0; hour < 24; hour += 0.5) {
      expect(Math.hypot(...sunInSky(hour)), `sky ${hour}`).toBeCloseTo(1, 5);
      expect(Math.hypot(...sunOutside(hour)), `town ${hour}`).toBeCloseTo(1, 5);
    }
  });

  it('is behind the window in the morning: the faces that look back at us are lit', () => {
    const at = side(sunInSky(9));
    expect(Math.abs(at)).toBeGreaterThan(100);
  });

  it('is held far to the left at the gold hour, out of the window and not in front of it', () => {
    const at = side(sunInSky(18.67));
    expect(at).toBeLessThan(-60);
    expect(at).toBeGreaterThan(-110);
    // (the afternoon's sun goes on to the left, it does not come back)
    const early = side(sunInSky(14));
    expect(Math.abs(at)).toBeGreaterThan(Math.abs(early) - 40);
  });

  it('lifts the low sun on the town, and leaves the high one where the sky shows it', () => {
    const low = sunInSky(18.9),
      lit = sunOutside(18.9);
    expect(lit[1]).toBeGreaterThan(low[1] + 0.05);
    const high = sunInSky(13),
      same = sunOutside(13);
    expect(same[1]).toBeCloseTo(high[1], 5);
    expect(same[0]).toBeCloseTo(high[0], 5);
  });

  it('looks for its shadows at the near blocks ahead of the window', () => {
    expect(SHADOW_AT.y).toBe(0);
    expect(SHADOW_AT.x * LOOK[0] + SHADOW_AT.z * LOOK[1]).toBeCloseTo(Math.hypot(SHADOW_AT.x, SHADOW_AT.z), 5);
  });
});
