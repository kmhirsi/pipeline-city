// A tower's slanted tops (`crown.ts`): a top cut by one sloping plane, the tower's own walls carried up to it; and a crown of two fins of
// the tower's glass, each cut at a slant, a gap between them.
import { Vector3 } from 'three';
import type * as threeTypes from 'three';
import { inset, Kind, wallsOf, Wide } from './basics';
import { block, facade, toward, unlit } from './crowning';
import type { Crowning, Tips } from './crowntypes';
import type { Rect, UV, V3 } from './types';

/** A corner's height in a top cut toward one corner, by its turns from that corner: the whole rise, half, none, half. */
const CORNERS = [1, 0.5, 0, 0.5] as const;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A wedge's foot, its corners' heights (in the order the walls turn), and its slope's metal (none: the tower's own glass goes on over it). */
interface Wedge {
  y0: number;
  tops: readonly number[];
  paint: threeTypes.Color | undefined;
}

/** The tower's own walls round the rect r from y0 up to each corner's own height, and the flat slope through them: of metal, or glazed as the walls are. */
function wedge(c: Crowning, r: Rect, { y0, tops, paint }: Wedge): void {
  const { m } = c,
    high = Math.max(...tops),
    fit = facade(c, [y0, high]),
    at = (i: number): number => tops[i % 4] ?? y0;
  for (const [i, [a, b, n]] of wallsOf(r).entries()) {
    const ya = at(i),
      yb = at(i + 1),
      len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (ya > y0 || yb > y0) {
      fit(len);
      m.quad(
        [
          [a[0], y0, a[2]],
          [b[0], y0, b[2]],
          [b[0], yb, b[2]],
          [a[0], ya, a[2]],
        ],
        n,
        [
          [0, y0],
          [len, y0],
          [len, yb],
          [0, ya],
        ],
      );
    }
  }
  if (paint === undefined) {
    fit(r.x1 - r.x0);
  } else {
    unlit(m);
    m.set(paint, Kind.Plain);
  }
  const ps: readonly [V3, V3, V3, V3] = [
      [r.x0, at(0), r.z1],
      [r.x1, at(1), r.z1],
      [r.x1, at(2), r.z0],
      [r.x0, at(3), r.z0],
    ],
    [p0, p1, p2, p3] = ps,
    up = new Vector3(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
      .cross(new Vector3(p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]))
      .normalize(),
    uv = (p: V3): UV => [p[0] - r.x0, p[1]];
  // (a glazed slope's panes run across it in the storeys' rows)
  m.quad(ps, [up.x, up.y, up.z], [uv(p0), uv(p1), uv(p2), uv(p3)]);
  unlit(m);
}

/** A line of light along the top of the wall from a to b at height y (a lit slant's high edge). */
function edgeLight({ m, b, glow }: Crowning, [p, q]: readonly [V3, V3], y: number): void {
  if (glow === undefined) {
    return;
  }
  m.set(glow, Kind.Led, { seed: b.seed % 991, look: [0, y - 0.3, 0, Wide.Up] }).box(
    {
      x0: Math.min(p[0], q[0]) - 0.12,
      x1: Math.max(p[0], q[0]) + 0.12,
      z0: Math.min(p[2], q[2]) - 0.12,
      z1: Math.max(p[2], q[2]) + 0.12,
    },
    [y - 0.6, y],
  );
}

/**
 * A top cut at a slant: the tower's walls carried up to one sloping plane of metal, its high edge over one wall (most often a long one, so
 * the slope is steep), or over one corner. A lit one has a line of light along its high edge. Its beacons stand on that edge's ends.
 */
export function slant(c: Crowning): Tips {
  const {
      b,
      top: { t },
      short,
      long,
      own,
      foot,
    } = c,
    wide = t.x1 - t.x0 >= t.z1 - t.z0,
    steep = own() < 0.7,
    // the high wall: one of the two long ones (walls 0 and 2 run along x), or one of the two short ones
    i = (wide === steep ? 0 : 1) + (own() < 0.5 ? 0 : 2),
    rise = steep ? clamp(short * (0.5 + own() * 0.5), 6, 38) : clamp(long * (0.26 + own() * 0.22), 6, 38),
    corner = own() < 0.25,
    glazed = own() < 0.5 || b.style === 'glass',
    // (a glass tower's slope is glazed as its walls are, and so is one in two of the others; the rest are of dark metal)
    paint = glazed ? undefined : toward(b, 0x3c_41_47, 0.75),
    y1 = foot + rise,
    tops = [0, 1, 2, 3].map((j) => {
      if (corner) {
        return foot + rise * (CORNERS[(j - i + 4) % 4] ?? 0);
      }
      return j === i || j === (i + 1) % 4 ? y1 : foot;
    }),
    walls = wallsOf(t),
    [p, q] = walls[i] ?? [
      [0, 0, 0],
      [0, 0, 0],
    ];
  wedge(c, t, { y0: foot, tops, paint });
  if (corner) {
    return { at: [[p[0], y1, p[2]]], open: false };
  }
  edgeLight(c, [p, q], y1);
  return {
    at: [
      [p[0] + (q[0] - p[0]) * 0.04, y1, p[2] + (q[2] - p[2]) * 0.04],
      [p[0] + (q[0] - p[0]) * 0.96, y1, p[2] + (q[2] - p[2]) * 0.96],
    ],
    open: false,
  };
}

/** One fin on the rect r: the tower's glass from the parapet up to a slant, `lo` at one end and `hi` over its wall i. A lit one has a line of light on its high edge. Its tip. */
function fin(c: Crowning, r: Rect, [i, lo, hi]: readonly [number, number, number]): V3 {
  const [p, q] = wallsOf(r)[i] ?? [
    [0, 0, 0],
    [0, 0, 0],
  ];
  wedge(c, r, {
    y0: c.foot,
    tops: [0, 1, 2, 3].map((j) => (j === i || j === (i + 1) % 4 ? hi : lo)),
    paint: undefined,
  });
  edgeLight(c, [p, q], hi);
  return [(p[0] + q[0]) / 2, hi, (p[2] + q[2]) / 2];
}

/**
 * A crown of two fins: the tower's two long walls carried on up as slim slabs of its own glass, each cut at a slant toward the same end, one
 * lower than the other, a gap between them. In the gap, the roof's plant in a dark block; on a lit one, a slot of lit glass. Its beacons
 * stand on the fins' high ends.
 */
export function fins(c: Crowning): Tips {
  const {
      m,
      b,
      top: { t, h },
      short,
      k,
      own,
      foot,
      glow,
    } = c,
    wide = t.x1 - t.x0 >= t.z1 - t.z0,
    deep = clamp(short * (0.2 + own() * 0.08), 2.6, 9),
    high = clamp((16 + own() * 16) * k, 12, 46),
    less = 0.55 + own() * 0.25,
    lean = 0.35 + own() * 0.3,
    // the fins' high ends: over a short wall (walls 1 and 3 are a wide tower's short ones)
    i = (wide ? 1 : 0) + (own() < 0.5 ? 0 : 2),
    swap = own() < 0.5,
    near: Rect = wide ? { ...t, z0: t.z1 - deep } : { ...t, x0: t.x1 - deep },
    far: Rect = wide ? { ...t, z1: t.z0 + deep } : { ...t, x1: t.x0 + deep },
    [first, second] = swap ? [far, near] : [near, far],
    core = inset(wide ? { ...t, z0: far.z1, z1: near.z0 } : { ...t, x0: far.x1, x1: near.x0 }, 0.05),
    slot = wide
      ? { ...core, x0: core.x0 + deep, x1: core.x1 - deep }
      : { ...core, z0: core.z0 + deep, z1: core.z1 - deep },
    y = h + high * lean * less * 0.85;
  if (glow === undefined) {
    block(c, [slot, h, y], toward(b, 0x4b_50_56, 0.7));
  } else {
    m.set(glow, Kind.Crown, { seed: b.seed, look: [2.4, h, y - h, 0.6] }).box(slot, [h, y], { top: true });
  }
  return {
    at: [
      fin(c, first, [i, foot + high * lean, foot + high]),
      fin(c, second, [i, foot + high * lean * less, foot + high * less]),
    ],
    open: false,
  };
}
