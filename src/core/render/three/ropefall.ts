// The curve a cable with a free end starts from (ropecurve.ts), and the boxes it keeps out of as they stand against its walls. The rope settles from there, so
// the start is on the right side of every part: a cable that starts through a part stays through it. Pure maths, no Three.
import type { Start } from './ropecurve';
import type { Plane, RopeSpec, Solid, V3 } from './ropetypes';

const AXES = [0, 1, 2] as const;

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const on = (p: V3, way: V3, by: number): V3 => [p[0] + way[0] * by, p[1] + way[1] * by, p[2] + way[2] * by];

/** How far past a wall a box that stands against it goes on: no cable goes out behind it. */
const BEHIND = 1e5;

/** The box with the faces that lie at the wall or behind it (nearer than a cable is thick) put far behind it. */
function against(s: Solid, planes: readonly Plane[], r: number): Solid {
  const min: V3 = [...s.min],
    max: V3 = [...s.max];
  for (const { n, d } of planes) {
    for (const j of AXES) {
      if (n[j] > 0.999 && min[j] - 2 * r < d) {
        min[j] = d - BEHIND;
      }
      if (n[j] < -0.999 && max[j] + 2 * r > -d) {
        max[j] = BEHIND - d;
      }
    }
  }
  return { ...s, min, max };
}

/** Does the box `t` cover the whole of the box `s` across the axis `j`? */
const covers = (t: Solid, s: Solid, j: number): boolean =>
  AXES.every((k) => k === j || (t.min[k] <= s.min[k] && t.max[k] >= s.max[k]));

/** The box with each face that another box covers (nearer than a cable is thick) put on that one's far side: a cable between the two would be pushed from one into the other for good. */
function stacked(s: Solid, all: readonly Solid[], r: number): Solid {
  const min: V3 = [...s.min],
    max: V3 = [...s.max];
  for (const t of all) {
    for (const j of AXES) {
      if (t === s || !covers(t, s, j)) {
        continue;
      }
      if (t.max[j] + 2 * r > s.min[j] && t.min[j] < s.min[j]) {
        min[j] = Math.min(min[j], t.min[j]);
      }
      if (t.min[j] - 2 * r < s.max[j] && t.max[j] > s.max[j]) {
        max[j] = Math.max(max[j], t.max[j]);
      }
    }
  }
  return { ...s, min, max };
}

/** The boxes as a cable of radius `r` between the planes meets them: one that stands on the floor, against a wall or on another has no way out there. */
export const standing = (solids: readonly Solid[], planes: readonly Plane[], r: number): Solid[] =>
  solids.map((s) => against(stacked(s, solids, r), planes, r));

/** Does a cable of radius `r` at `p` go into nothing? */
function clear(p: V3, { r = 0, planes = [], solids = [] }: RopeSpec): boolean {
  return (
    planes.every(({ n, d }) => dot(p, n) >= d + r) &&
    solids.every((s) => AXES.some((j) => p[j] <= s.min[j] - r || p[j] >= s.max[j] + r))
  );
}

/** The level ways a cable goes on over what stops its fall: toward the viewer first, then to a side, then back. */
const LEVEL: readonly V3[] = [
  [0, 0, 1],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, -1],
];

/** The first of the ways a cable goes `by` along from `p` and stays clear. */
const openWay = (s: RopeSpec, p: V3, { ways, by }: { ways: readonly V3[]; by: number }): V3 | undefined =>
  ways.find((w) => clear(on(p, w, by), s) && clear(on(p, w, by / 2), s));

/** How far a way may turn back on the last one (their dot product at the least). */
const BACK = -0.5;

/**
 * The points of a cable with a free end: straight out of the plug, then down; along the top of a part or the floor where it meets one, and down again past
 * its edge. One that comes up out of a hole lies over: a cable that falls back along itself stands on its fold.
 */
export function fallPath(s: RopeSpec, { n, length, lead, down }: Start): (i: number) => V3 {
  const { at, dir } = s.a,
    seg = length / (n - 1),
    out = lead * 2,
    level: V3[] = [dir, ...LEVEL].filter((w) => Math.abs(dot(w, down)) < 0.5),
    pts: V3[] = [at];
  let p = at,
    last = dir;
  for (let i = 1; i < n; i++) {
    const free = i * seg > out,
      ahead = last,
      ways = free ? [down, ...level].filter((w) => dot(w, ahead) > BACK) : [dir],
      way: V3 = openWay(s, p, { ways, by: seg }) ?? (free ? level[0] : dir) ?? down;
    p = on(p, way, seg);
    last = way;
    pts.push(p);
  }
  return (i) => pts[i] ?? at;
}
