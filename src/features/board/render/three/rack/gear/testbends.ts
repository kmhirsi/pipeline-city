// How tight a lead of the rack bends, for the tests.
import { bent } from './bends';
import type * as bendsTypes from './bends';

type P = readonly [number, number, number];
const less = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const long = (a: P): number => Math.hypot(...a);
/** The radius of the circle through three points. */
function round(a: P, b: P, c: P): number {
  const [u, v] = [less(b, a), less(c, b)],
    area = long([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
  return (long(u) * long(v) * long(less(c, a))) / (2 * Math.max(area, 1e-9));
}
/** The smallest radius of a way's middle line (mm). */
export function sharpest(way: readonly bendsTypes.Corner[], bend: number): number {
  const p = bent(way, bend, 0.05).filter((q, i, all) => i === 0 || long(less(q, all[i - 1] ?? q)) > 1e-3);
  return Math.min(...p.slice(1, -1).map((q, i) => round(p[i] ?? q, q, p[i + 2] ?? q)));
}
