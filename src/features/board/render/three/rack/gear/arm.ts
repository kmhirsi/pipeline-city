// The cable arm behind a server (docs/render/rack.md "The gear"): two flat links that fold behind the server and stretch out as it comes out on its rails, both
// pivots at the west. The leads ride on the outside of the links in lanes one over the other, so none crosses another. Pure sums in mm; the frame is the
// server's place in the rack: x across, y up from its floor, z from its rear at home. `inside`'s arm model can take the same numbers.
import type * as planTypes from '../plan';

type V3 = readonly [x: number, y: number, z: number];

/** The pivots' x; the links' middle height and how tall they are; the inner and the outer link behind the server's rear; how far the leads lie off a link. */
export const ARM = { x: -200, y: 59, tall: 42, inner: -41, outer: -61, off: 6, spare: 30, turn: 14 } as const;
/** The lanes' heights over the server's floor: the two power leads, then the management's and the two network leads. */
export const LANES = [44, 52, 59.5, 65.5, 71.5] as const;

type Flat = readonly [x: number, z: number];
/** A link: its two ends, and the side its leads lie on (a unit vector). */
export interface Link {
  from: Flat;
  to: Flat;
  out: Flat;
}

/** The two links with the server `out` of the way (0 to 1): from the server's pivot to the elbow, and from the elbow to the rack's. */
export function armLinks(
  out: number,
  { pull }: Pick<planTypes.Chassis, 'pull'>,
): { inner: Link; outer: Link; length: number } {
  const s = out * pull,
    length = pull / 2 + ARM.spare,
    a = Math.sqrt(length ** 2 - (s / 2) ** 2),
    ex = ARM.x + a,
    side = [s / 2 / length, a / length] as const;
  return {
    inner: { from: [ARM.x, s + ARM.inner], to: [ex, s / 2 + ARM.inner], out: side },
    outer: { from: [ex, s / 2 + ARM.outer], to: [ARM.x, ARM.outer], out: [side[0], -side[1]] },
    length,
  };
}

const off = ([x, z]: Flat, [nx, nz]: Flat, k: number): Flat => [x + nx * k, z + nz * k];

/** The way of a lead along the arm at the height `y`: on the inner link, round the elbow, on the outer one to the rack's pivot. */
export function armPath(out: number, y: number, chassis: Pick<planTypes.Chassis, 'pull'>): V3[] {
  const { inner, outer, length } = armLinks(out, chassis),
    along = ({ from, to }: Link): Flat => [(to[0] - from[0]) / length, (to[1] - from[1]) / length],
    d1 = along(inner),
    d2 = along(outer),
    a = off(inner.from, inner.out, ARM.off),
    b = off(inner.to, inner.out, ARM.off),
    c = off(outer.from, outer.out, ARM.off),
    d = off(outer.to, outer.out, ARM.off);
  return [off(a, d1, 16), b, off(b, d1, ARM.turn), off(c, d2, -ARM.turn), c, off(d, d2, -16)].map(([x, z]) => [
    x,
    y,
    z,
  ]);
}

/** A point of the arm's middle line, `u` from the server's pivot (0) to the rack's (1), with the server `out` of the way. */
export function armPoint(out: number, u: number, chassis: Pick<planTypes.Chassis, 'pull'>): V3 {
  const { inner, outer } = armLinks(out, chassis),
    { from, to } = u < 0.5 ? inner : outer,
    k = u < 0.5 ? u * 2 : u * 2 - 1;
  return [from[0] + (to[0] - from[0]) * k, ARM.y, from[1] + (to[1] - from[1]) * k];
}
