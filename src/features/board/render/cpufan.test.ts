import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { cpuFan } from './cpufan';
import { cpuCaps } from './devices';
import { DIE, PKG } from './layout/layout';
import type * as layoutTypes from './layout/layout';

const W = 3;
const runs = cpuFan(PKG, DIE, cpuCaps());
type Pt = readonly [number, number];
/** The point `k` of a run (from its end when below 0). */
const at = (r: readonly Pt[], k: number): Pt => must(r.at(k), 'a run is four points');
/** Whether the straight run from (`x`, `y`) to (`u`, `v`) meets the capacitor `c`. */
const meets = ([x, y]: Pt, [u, v]: Pt, c: layoutTypes.Rect): boolean =>
  Math.max(x, u) + W / 2 > c.x &&
  Math.min(x, u) - W / 2 < c.x + c.w &&
  Math.max(y, v) + W / 2 > c.y &&
  Math.min(y, v) - W / 2 < c.y + c.h;

describe("the runs on the processor's substrate", () => {
  it('start at a pad of the inner row and end at the die, two in each gap of the ring', () => {
    // 23 capacitors along the long sides, 19 along the short ones
    expect(runs).toHaveLength(2 * 2 * (22 + 18));
    for (const r of runs) {
      const [a, b] = [at(r, 0), at(r, -1)],
        off = Math.min(a[0] - PKG.x, PKG.x + PKG.w - a[0], a[1] - PKG.y, PKG.y + PKG.h - a[1]);
      expect(off).toBeCloseTo(68, 6);
      const out = Math.max(DIE.x - b[0], b[0] - DIE.x - DIE.w, DIE.y - b[1], b[1] - DIE.y - DIE.h);
      // (the outermost pair of a short side stops level with the die's corner, under the lid's rim)
      expect(out).toBeGreaterThanOrEqual(-1e-6);
      expect(out).toBeLessThan(10);
    }
  });

  it('pass between the capacitors, clear of each', () => {
    expect(runs.flatMap((r) => cpuCaps().filter((c) => meets(at(r, 2), at(r, -1), c)))).toStrictEqual([]);
  });
});
