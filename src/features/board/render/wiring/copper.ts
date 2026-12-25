// The shape of the board's copper, for its drawing (`boardCopper.ts`) and for the light that runs in it (`three/tracelight/`): the width of each
// bus's trace by its role, the gap of a differential pair, and the round corners. Both read it, so the light stays inside the copper. Pure geometry.
import { slice, surfaced } from './arc';
import type { Bus, BusKind, Lane, Pt } from './types';

/** The strand widths (units): a memory line, a line of a fast pair, and any other signal. A power run is as wide as its bus. */
const W_MEM = 5.2,
  W_PAIR = 2.8,
  W_SIGNAL = 3.4;
/** The radius of a bend (units): a bend in a tight zigzag takes half of its shortest leg. */
const BEND = 26;
/** The buses that carry power on the surface. */
const POWER: ReadonlySet<BusKind> = new Set<BusKind>(['pwr12', 'pwrcpu', 'vdimm', 'vcore']);

export const isPowerRun = (id: BusKind): boolean => POWER.has(id);

/** The width of one strand of a bus's trace. */
export function strandWidth(b: Bus): number {
  if (isPowerRun(b.id)) {
    return b.w;
  }
  if (b.id === 'mem') {
    return W_MEM;
  }
  return b.pair === true ? W_PAIR : W_SIGNAL;
}

/** How far each strand of a pair runs from the lane's centre line (0: a single trace). */
export const pairOffset = (b: Bus): number => (b.pair === true && !isPowerRun(b.id) ? b.w * 0.3 : 0);

const gap = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** A polyline with its corners rounded (each bend a short curve of `n` pieces). The ends stay. */
function fillet(pts: readonly Pt[], r = BEND, n = 4): Pt[] {
  return pts.flatMap((p, i) => {
    const a = pts[i - 1],
      b = pts[i + 1];
    if (!a || !b) {
      return [p];
    }
    const la = gap(a, p),
      lb = gap(p, b),
      k = Math.min(r, la / 2, lb / 2);
    if (k < 0.5) {
      return [p];
    }
    const s: Pt = [p[0] + ((a[0] - p[0]) / la) * k, p[1] + ((a[1] - p[1]) / la) * k],
      e: Pt = [p[0] + ((b[0] - p[0]) / lb) * k, p[1] + ((b[1] - p[1]) / lb) * k];
    return Array.from({ length: n + 1 }, (_, j): Pt => {
      const t = j / n,
        u = 1 - t;
      return [u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]];
    });
  });
}

/** A stretch of a lane on the surface: its rounded points, and the arc lengths along the lane where it starts and ends. */
export interface Stretch {
  pts: Pt[];
  from: number;
  to: number;
}

/** The stretches of a lane that show (it dives under what it crosses: `Lane.hops`), their corners rounded. */
export const stretches = (lane: Lane): Stretch[] =>
  surfaced(lane, 0, lane.len)
    .map(([from, to]) => ({ pts: fillet(slice(lane, from, to)), from, to }))
    .filter((s) => s.pts.length > 1);
