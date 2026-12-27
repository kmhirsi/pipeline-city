import { describe, expect, it } from 'vitest';
import * as plan from './plan';

const { COIL, DRUM, FILTER, OUTSIDE, TUBES } = plan;

describe('the air conditioner', () => {
  it('has a drum fan that turns free of the coil', () => {
    for (const [a, b] of COIL.slabs) {
      for (let u = 0; u <= 1; u += 0.05) {
        const z = a[0] + (b[0] - a[0]) * u,
          y = a[1] + (b[1] - a[1]) * u;
        expect(Math.hypot(z - DRUM.z, y - DRUM.y)).toBeGreaterThan(DRUM.r + COIL.thick / 2);
      }
    }
    expect(FILTER.x1).toBeLessThan(COIL.x1);
  });

  it('sends the refrigerant round through all its parts and back to the compressor', () => {
    const { pts, marks } = plan.loopWay();
    expect(pts.at(-1)).toStrictEqual(pts[0]);
    expect(marks).toHaveLength(8);
    expect(marks).toStrictEqual(marks.toSorted((a, b) => a - b));
    expect(marks.at(-1)).toBe(pts.length - 1);
    // (the tubes end at the end where they began, next to the pipes)
    expect(TUBES).toHaveLength(10);
    const depths = pts.map((p) => p[2]);
    expect(depths.filter((z) => z > 0).length).toBeGreaterThan(20);
    expect(depths.filter((z) => z < OUTSIDE.z[1]).length).toBeGreaterThan(20);
  });
});
