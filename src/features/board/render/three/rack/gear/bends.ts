// How a lead of the rack bends (docs/render/rack.md "The gear"): every corner of its way is an arc of a real radius, never under what its kind of cable takes. The
// radius is a rule here, in one place, and `bends.test.ts` holds every lead to it. Pure, in mm.

type V3 = readonly [x: number, y: number, z: number];
/** A corner of a way: its place, and how wide an arc it asks for when that is not the lead's own radius; it gets what fits. */
export type Corner = readonly [x: number, y: number, z: number, r?: number];

/** The least radius at the inside of a bend: a copper lead's by its diameter, a fibre's in mm. */
export const LEAST = { copper: 4, fibre: 30 } as const;
export const leastInside = ({ r, fibre = false }: { r: number; fibre?: boolean }): number =>
  fibre ? LEAST.fibre : LEAST.copper * 2 * r;
/** The radius that a lead's middle line bends by: the least at its inside, and a little more. */
export const bendOf = (lead: { r: number; fibre?: boolean }): number => leastInside(lead) * 1.03 + lead.r;

const sub = (a: Corner, b: Corner): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v: V3): number => Math.hypot(...v);
const unit = (v: V3): V3 => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `a` and `k` times `b`. */
export const plus = (a: Corner, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** The corner where a run of `a` to `b` hangs lowest, `drop` under its middle: so wide an arc that the run is one curve. */
export function sag(a: Corner, b: Corner, drop: number): Corner {
  const half = len(sub(b, a)) / 2;
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - drop, (a[2] + b[2]) / 2, (half * half * 0.75) / (2 * drop)];
}

interface Turn {
  /** The ways in and out, the angle between them, how much of each leg the arc takes by the lead's own radius, and how much more by the corner's. */
  a: V3;
  b: V3;
  angle: number;
  take: number;
  more: number;
}
/** The turn at each corner. */
function turnsOf(way: readonly Corner[], bend: number): Turn[] {
  return way.map((p, i) => {
    const a = unit(sub(p, way[i - 1] ?? p)),
      b = unit(sub(way[i + 1] ?? p, p)),
      inner = i > 0 && i + 1 < way.length,
      cos = Math.min(1, Math.max(-1, dot(a, b))),
      angle = inner ? Math.acos(cos) : 0,
      half = Math.tan(Math.min(angle, 3) / 2),
      r = p[3] ?? bend;
    return { a, b, angle, take: Math.min(r, bend) * half, more: Math.max(0, r - bend) * half };
  });
}
/** What each corner takes of its legs: first each its own; two that do not both fit in a leg share it. Then the wide ones take what is left, as far as they ask. */
function takes(way: readonly Corner[], turns: readonly Turn[]): number[] {
  const legs = way.slice(1).map((p, i) => len(sub(p, way[i] ?? p))),
    /** The least share that a corner's two legs give to what it asks. */
    share = (i: number, ask: (t: Turn) => number, room: readonly number[]): number => {
      const parts = [i - 1, i].map((k) => {
        const [s, e] = [turns[k], turns[k + 1]],
          both = s && e ? ask(s) + ask(e) : 0;
        return both > 0 ? Math.max(0, room[k] ?? 0) / both : 1;
      });
      return Math.min(1, ...parts);
    },
    own = turns.map((t, i) => t.take * share(i, (o) => o.take, legs)),
    left = legs.map((l, k) => l - (own[k] ?? 0) - (own[k + 1] ?? 0));
  return turns.map((t, i) => (own[i] ?? 0) + t.more * share(i, (o) => o.more, left));
}

/**
 * The way with an arc at each corner. Where two arcs do not fit in the leg between them they are less wide: the test says where that is under the least.
 * `step`: the most that a piece of an arc turns (rad).
 */
export function bent(way: readonly Corner[], bend: number, step = 0.26): V3[] {
  const turns = turnsOf(way, bend),
    fit = takes(way, turns);
  return way.flatMap((p, i): V3[] => {
    const { a = [0, 0, 0], b = [0, 0, 0], angle = 0 } = turns[i] ?? {},
      take = fit[i] ?? 0;
    if (angle < 1e-3 || take < 1e-3) {
      return [[p[0], p[1], p[2]]];
    }
    const n = Math.max(1, Math.ceil(angle / step)),
      from = plus(p, a, -take),
      r = take / Math.tan(angle / 2),
      // (the way from the arc's start to its middle, square to the way in)
      side = unit(plus(b, a, -dot(a, b)));
    return Array.from({ length: n + 1 }, (_, k) => {
      const t = (angle * k) / n;
      return plus(plus(from, a, r * Math.sin(t)), side, r * (1 - Math.cos(t)));
    });
  });
}
