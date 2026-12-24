// A skin through rings of corners into the buildings' mass (`mass.ts`): a spire's blade and its ribs (`glassSpire.ts`), and a band of
// eight sides round a middle (a needle, a tank).
import { Vector3 } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { Wide } from './basics';
import type { Mass } from './mass';
import type { V3 } from './types';

/** A band of eight sides round the middle through these radii and heights, its flats facing the tower's walls (a needle, a tank). */
export function lathe(
  m: Mass,
  [cx, cz]: readonly [number, number],
  profile: readonly (readonly [number, number])[],
): void {
  skin(
    m,
    profile.map(([r, y]) =>
      Array.from({ length: SEG.spireSides }, (_, i): V3 => {
        const a = -(i + 0.5) * ((Math.PI * 2) / SEG.spireSides);
        return [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
      }),
    ),
  );
}

/** One band of `skin` between a ring and the next (and their middles, if given). */
function skinBand(
  m: Mass,
  [lo, hi]: readonly [readonly V3[], readonly V3[]],
  ends?: readonly [V3 | undefined, V3 | undefined],
): void {
  for (const [i, a] of lo.entries()) {
    const j = (i + 1) % lo.length,
      b = lo[j],
      c = hi[j],
      d = hi[i];
    if (!b || !c || !d) {
      continue;
    }
    const n = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])
      .cross(new Vector3(d[0] - b[0], d[1] - b[1], d[2] - b[2]))
      .normalize();
    const nn: V3 = [n.x, n.y, n.z],
      len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const at = (p: V3, mid: V3 | undefined, u: number): void => {
      if (mid) {
        m.lk = [mid[0], 0, mid[2], Wide.Across];
      }
      m.vert(p, nn, [u, p[1]]);
    };
    at(a, ends?.[0], 0);
    at(b, ends?.[0], len);
    at(c, ends?.[1], len);
    at(a, ends?.[0], 0);
    at(c, ends?.[1], len);
    at(d, ends?.[1], 0);
  }
}

/**
 * A skin through rings of corners, each ring turning the way a box's walls do, its faces flat. Each face's u runs along its lower edge, v is the
 * height. `mids`: each ring's own middle, round which it holds a pixel's width far off.
 */
export function skin(m: Mass, rings: readonly (readonly V3[])[], mids?: readonly V3[]): void {
  for (let k = 0; k + 1 < rings.length; k++) {
    const lo = rings[k],
      hi = rings[k + 1];
    if (lo && hi) {
      skinBand(m, [lo, hi], mids && [mids[k], mids[k + 1]]);
    }
  }
}
