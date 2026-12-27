import { describe, expect, it } from 'vitest';
import { outline, stack, well } from './rings';
import type * as threeTypes from 'three';

/** The volume a shut mesh holds: more than nothing when its faces look out. */
function volume(g: threeTypes.BufferGeometry): number {
  const p = g.getAttribute('position');
  let v = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [ax, ay, az] = [p.getX(i), p.getY(i), p.getZ(i)],
      [bx, by, bz] = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)],
      [cx, cy, cz] = [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)];
    v += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

const BOX = { w: 20, d: 10, r: 0.05 };

describe('stack', () => {
  it('builds a shut plate whose faces look out', () => {
    expect(volume(stack(BOX, [{ y: 0 }, { y: 3 }], { seg: 1, under: true }))).toBeCloseTo(600, 0);
  });

  it('draws an outline in by its inset', () => {
    const cut = volume(stack(BOX, [{ y: 0 }, { y: 3, inset: 1 }], { seg: 1, under: true }));
    expect(cut).toBeLessThan(600);
    expect(cut).toBeGreaterThan(18 * 8 * 3);
  });

  it('leaves a hole open, and its well shuts it', () => {
    const hole = outline({ w: 8, d: 4, r: 0.05 }, { y: 0 }, 1),
      { wall, floor } = well(hole, 3, 1);
    const open = stack(BOX, [{ y: 0 }, { y: 3 }], { seg: 1, under: true, holes: [hole] });
    expect(volume(open) + volume(wall) + volume(floor)).toBeCloseTo(600 - 32, 0);
  });
});
