// How much of the sky over a point a box takes away: the form factor of its sides toward the point, exact (Lambert's formula for a polygon), so the shade it leaves
// on the floor and on a wall needs no rays and no baked file. Pure maths.
type V3 = readonly [number, number, number];

/** A box in a thing's own frame (units), and how much of the light it stops (1: a solid one). */
export interface ShadeBox {
  x: readonly [number, number];
  y: readonly [number, number];
  z: readonly [number, number];
  k: number;
}

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** One edge's part of the form factor, from the ways to its two ends. */
function edge(a: V3, b: V3, n: V3): number {
  const c = cross(a, b),
    s = Math.hypot(...c);
  return s < 1e-9 ? 0 : (Math.atan2(s, dot(a, b)) * dot(c, n)) / s;
}

/** Each axis, with the two others in turn. */
const AXES = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
] as const;
/** A rect's corners in order: which end of each of its two axes. */
const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as const;

/** The side of `box` on the plane `at` of the first of its axes, as its four corners in order. */
function side(box: ShadeBox, [k, u, v]: (typeof AXES)[number], at: number): V3[] {
  const ends = [box.x, box.y, box.z] as const;
  return CORNERS.map(([i, j]) => {
    const p: [number, number, number] = [0, 0, 0];
    p[k] = at;
    p[u] = ends[u][i];
    p[v] = ends[v][j];
    return p;
  });
}

/** The way from `p` to `q`, one unit long or none, not under the plane of `n` (what is under it gives the point no light). */
function way(p: V3, q: V3, n: V3): V3 {
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
    under = Math.min(0, dot(d, n));
  return [d[0] - n[0] * under, d[1] - n[1] * under, d[2] - n[2] * under];
}

/** The share (0 to 1) of the light on the point `p` of a surface that looks along `n` which `box` takes away. */
function boxShade(p: V3, n: V3, box: ShadeBox): number {
  let sum = 0,
    within = 0;
  for (const axes of AXES) {
    const [k] = axes,
      [lo, hi] = ([box.x, box.y, box.z] as const)[k];
    if (p[k] >= lo && p[k] <= hi) {
      within++;
      continue; // (neither side of this axis looks at the point)
    }
    const to = side(box, axes, p[k] < lo ? lo : hi).map((q) => way(p, q, n));
    let face = 0;
    for (const [i, a] of to.entries()) {
      face += edge(a, to[(i + 1) % 4] ?? a, n);
    }
    sum += Math.abs(face) / (2 * Math.PI);
  }
  // (a point under a box that stands on it sees none of its sides: it gets no light)
  return box.k * (within === 3 ? 1 : Math.min(1, sum));
}

/** The share of the light that is left at `p` behind all of `boxes`. */
export function openAt(p: V3, n: V3, boxes: readonly ShadeBox[]): number {
  let open = 1;
  for (const b of boxes) {
    open *= 1 - boxShade(p, n, b);
  }
  return open;
}
