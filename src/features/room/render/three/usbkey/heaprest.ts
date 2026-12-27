// How a key comes to rest in the heap: it goes down flat until something stops it, on the desk or on the keys under it, and leans over them. A key's
// middle plane is y + p·u + r·v over its own length `u` and width `v`; it lies where its middle is lowest with no part of it inside the desk or a
// key under it. That is a small linear programme in y, p and r, and its answer is stable: the middle lies between the points it rests on. Pure.
import { PLUG_SOLID, SPECS, TIP, solidsOf } from './dims';
import type { Form, Solid } from './types';

/** A key's place on the desk: its origin (layout x, room z) and its turn (rad; 0 points its connector east, a quarter turn at the viewer). */
export interface Lying {
  x: number;
  z: number;
  a: number;
  form: Form;
}

/** A key at rest: the height of its origin over the desk, its slope along its length and across it (toward the viewer at turn 0). */
export interface Rest extends Lying {
  y: number;
  p: number;
  r: number;
}

/** "k·y + p·u + r·v is at least `h`": the plane is that high at (u, v) (`k` 1), or no steeper than that (`k` 0). */
interface Floor {
  k: number;
  u: number;
  v: number;
  h: number;
}
type Plane = Pick<Rest, 'y' | 'p' | 'r'>;

/** The steps of the samples along a box and across it, the air left between two keys, and what counts as touching. */
const ALONG = 14,
  ACROSS = 5,
  AIR = 2,
  TOUCH = 0.25;

/** How steep a key may lie, along it and across it: steeper, it would slide off, and its label would look away. */
const STEEP: readonly Floor[] = [
  { k: 0, u: -1, v: 0, h: -0.32 },
  { k: 0, u: 1, v: 0, h: -0.32 },
  { k: 0, u: 0, v: -1, h: -0.2 },
  { k: 0, u: 0, v: 1, h: -0.2 },
];

const at = (s: Plane, u: number, v: number): number => s.y + s.p * u + s.r * v;

/** The samples of a box, its edges included (its width runs toward the viewer, against the frame's y). */
function samples(b: Solid): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= ALONG; i++) {
    for (let j = 0; j <= ACROSS; j++) {
      out.push([b.x0 + ((b.x1 - b.x0) * i) / ALONG, -b.y1 + ((b.y1 - b.y0) * j) / ACROSS]);
    }
  }
  return out;
}

const toDesk = (k: Lying, [u, v]: readonly [number, number]): [number, number] => {
  const c = Math.cos(k.a),
    s = Math.sin(k.a);
  return [k.x + u * c - v * s, k.z + u * s + v * c];
};
const toKey = (k: Lying, [x, z]: readonly [number, number]): [number, number] => {
  const c = Math.cos(k.a),
    s = Math.sin(k.a),
    dx = x - k.x,
    dz = z - k.z;
  return [dx * c + dz * s, dz * c - dx * s];
};

const top = (b: Solid): number => b.z;
const down = (b: Solid): number => b.down ?? b.z;

/** The key's thickness over its middle (`of`: or under it) at the point (u, v) of it; null: the point is beside it. */
export function halfAt(form: Form, [u, v]: readonly [number, number], of = top): number | null {
  let half: number | null = null;
  for (const b of solidsOf(form)) {
    if (u >= b.x0 && u <= b.x1 && -v >= b.y0 && -v <= b.y1) {
      half = Math.max(half ?? 0, of(b));
    }
  }
  return half;
}

/** What the keys under it ask of key `k`, at the samples of both. */
function floors(k: Lying, under: readonly Rest[]): Floor[] {
  const out: Floor[] = [],
    own = solidsOf(k.form).flatMap((b) => samples(b).map((q) => ({ q, half: down(b) })));
  for (const { q, half } of own) {
    out.push({ k: 1, u: q[0], v: q[1], h: half });
    for (const o of under) {
      const w = toKey(o, toDesk(k, q)),
        height = halfAt(o.form, w);
      if (height !== null) {
        out.push({ k: 1, u: q[0], v: q[1], h: at(o, w[0], w[1]) + height + half + AIR });
      }
    }
  }
  for (const o of under) {
    for (const b of solidsOf(o.form)) {
      for (const w of samples(b)) {
        const q = toKey(k, toDesk(o, w)),
          half = halfAt(k.form, q, down);
        if (half !== null) {
          out.push({ k: 1, u: q[0], v: q[1], h: at(o, w[0], w[1]) + b.z + half + AIR });
        }
      }
    }
  }
  return out;
}

/** The plane that just meets three of them, if one does. */
function through(a: Floor, b: Floor, c: Floor): Plane | null {
  const minor = (p: Floor, q: Floor): [number, number, number] => [
      p.u * q.v - p.v * q.u,
      p.v * q.k - p.k * q.v,
      p.k * q.u - p.u * q.k,
    ],
    [bc, ca, ab] = [minor(b, c), minor(c, a), minor(a, b)],
    det = a.k * bc[0] + a.u * bc[1] + a.v * bc[2];
  if (Math.abs(det) < 1e-6) {
    return null;
  }
  const of = (i: 0 | 1 | 2): number => (a.h * bc[i] + b.h * ca[i] + c.h * ab[i]) / det;
  return { y: of(0), p: of(1), r: of(2) };
}

/** How far the plane is over a floor. */
const over = (s: Plane, f: Floor): number => f.k * s.y + s.p * f.u + s.r * f.v - f.h;

/** The floor that the plane reaches into most; null: it is over all of them. */
function deepest(all: readonly Floor[], s: Plane): Floor | null {
  let worst: Floor | null = null,
    by = -TOUCH;
  for (const f of all) {
    const gap = over(s, f);
    if (gap < by) {
      [worst, by] = [f, gap];
    }
  }
  return worst;
}

/** The lowest plane (at `mid`) over the floors `on` and the new one, `stop`: it touches that one, which the last plane reached into, and two more. */
function lowest(on: readonly Floor[], stop: Floor, mid: number): Plane | null {
  let best: Plane | null = null;
  for (const [i, a] of on.entries()) {
    for (const b of on.slice(i + 1)) {
      const s = through(a, b, stop);
      if (
        s &&
        (!best || at(s, mid, 0) < at(best, mid, 0) - 1e-6) &&
        on.every((f) => over(s, f) >= (f.k === 0 ? -1e-6 : -TOUCH))
      ) {
        best = s;
      }
    }
  }
  return best;
}

/** Key `k` at rest over the keys in `under`, which lie already: worked out. */
export function restOf(k: Lying, under: readonly Rest[]): Rest {
  const all = floors(k, under),
    { body } = SPECS[k.form],
    // (the body is the weight: the connector is light)
    mid = (body.x0 + PLUG_SOLID.x0) / 2;
  let on = [
    ...samples(body)
      .filter(([u, v]) => (u === body.x0 || u === body.x1) && (v === -body.y1 || v === -body.y0))
      .map(([u, v]): Floor => ({ k: 1, u, v, h: down(body) })),
    ...STEEP,
  ];
  let s: Plane = { y: body.z, p: 0, r: 0 };
  for (let tries = 0; tries < 40; tries++) {
    const worst = deepest(all, s);
    if (!worst) {
      break;
    }
    const next = lowest(on, worst, mid);
    if (!next) {
      break;
    }
    on.push(worst);
    s = next;
    // (what it stands well clear of now holds it no more)
    on = on.length > 14 ? on.filter((f) => f.k === 0 || over(next, f) < 40 || f.h === body.z) : on;
  }
  // (the last word is with all of them: what still reaches into it lifts it)
  const short = Math.min(0, ...all.map((f) => over(s, f)));
  return { ...k, ...s, y: s.y - short };
}

/** The corners of the rectangle round a key, on the desk. */
function corners(k: Lying): [number, number][] {
  const all = solidsOf(k.form),
    us = [Math.min(...all.map((b) => b.x0)), TIP],
    vs = [-Math.max(...all.map((b) => b.y1)), -Math.min(...all.map((b) => b.y0))];
  return us.flatMap((u) => vs.map((v) => toDesk(k, [u, v])));
}

/** Can the two keys touch, seen from above? Not when a side of one has the whole other one beyond it. */
function meet(a: Lying, b: Lying): boolean {
  const [ca, cb] = [corners(a), corners(b)];
  return [a.a, a.a + Math.PI / 2, b.a, b.a + Math.PI / 2].every((turn) => {
    const along = ([x, z]: readonly [number, number]): number => x * Math.cos(turn) + z * Math.sin(turn),
      [pa, pb] = [ca.map((c) => along(c)), cb.map((c) => along(c))];
    return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
  });
}

/** What the last keys came to: a key among the same neighbours lies the same way, so only what is round a change is worked out again. */
const known = new Map<string, Rest>();
const KEPT = 200;
const sigOf = (k: Lying | Rest): string => [k.form, k.x, k.z, k.a, 'y' in k ? k.y : 0].join(',');

/** Key `k` at rest over the keys in `lying`. */
function restOn(k: Lying, lying: readonly Rest[]): Rest {
  const near = lying.filter((o) => meet(o, k)),
    sig = [k, ...near].map((o) => sigOf(o)).join(';'),
    rest = known.get(sig) ?? restOf(k, near);
  known.delete(sig);
  known.set(sig, rest);
  for (const old of [...known.keys()].slice(0, Math.max(0, known.size - KEPT))) {
    known.delete(old);
  }
  return rest;
}

/** A whole heap at rest, each key on those before it. */
export function restAll(keys: readonly Lying[]): Rest[] {
  const out: Rest[] = [];
  for (const k of keys) {
    out.push(restOn(k, out));
  }
  return out;
}
