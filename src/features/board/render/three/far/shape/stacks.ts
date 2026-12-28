// Fins that stand in a row are one body (docs/render/farpc.md "The shape").
import { at } from './types';
import type * as soupTypes from './soup';

type Body = soupTypes.Body;

/** Sheets of one part nearer each other than this are fins of one body, and so many make one. */
const PITCH = 130,
  FINS = 4;

/** Is the body a flat sheet? */
function isFin({ lo, hi, ways }: Body): boolean {
  const [x, y, z] = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]],
    faces = [y * z, z * x, x * y];
  return faces.some((f, k) => at(ways, 2 * k) > 0.6 * f && f > 4 * Math.min(...faces.filter((_, j) => j !== k)));
}

/** Many bodies as one. */
function joined(all: readonly Body[]): Body | null {
  const [first] = all;
  if (!first) {
    return null;
  }
  const out: Body = {
    ...first,
    lo: [...first.lo],
    hi: [...first.hi],
    ways: [0, 0, 0, 0, 0, 0],
    area: 0,
    tris: [],
    fins: all,
  };
  for (const b of all) {
    for (let k = 0; k < 3; k++) {
      out.lo[k] = Math.min(at(out.lo, k), at(b.lo, k));
      out.hi[k] = Math.max(at(out.hi, k), at(b.hi, k));
    }
    for (let w = 0; w < 6; w++) {
      out.ways[w] = at(out.ways, w) + at(b.ways, w);
    }
    out.area += b.area;
    out.tris.push(...b.tris);
  }
  return out;
}

/** The fins of a stack: their thin axis, where the first starts on it, their pitch and how thick they are. Null: it is no stack. */
export function finsOf({ fins }: Body): { axis: number; start: number; pitch: number; thick: number } | null {
  const first = fins?.[0],
    last = fins?.at(-1);
  if (!fins || !first || !last) {
    return null;
  }
  const size = [0, 1, 2].map((k) => at(first.hi, k) - at(first.lo, k)),
    thick = Math.min(...size),
    axis = size.indexOf(thick),
    start = at(first.lo, axis);
  return { axis, start, pitch: (at(last.lo, axis) - start) / (fins.length - 1), thick };
}

/** So many bodies of one part, between the same two planes, whose boxes take this many times the space of one box round them all, cross each other. */
const RING = 12,
  OVERLAP = 2;

const space = ({ lo, hi }: Body): number => (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]);

/** The bodies, with those that cross each other marked. */
function withCrossed(bodies: readonly Body[]): Body[] {
  const out: Body[] = [],
    like = new Map<string, Body[]>();
  for (const b of bodies) {
    // (the fins of a cooler stand round an axle that is the board's: z)
    const key = [b.part, b.tris.length, Math.round(b.lo[2] / 20), Math.round(b.hi[2] / 20)].join(' ');
    like.set(key, [...(like.get(key) ?? []), b]);
  }
  for (const list of like.values()) {
    const all = list.length < RING ? null : joined(list);
    let sum = 0;
    for (const b of list) {
      sum += space(b);
    }
    out.push(...(all && sum > OVERLAP * space(all) ? list.map((b) => ({ ...b, crossed: true })) : list));
  }
  return out;
}

/** The bodies with each stack of fins as one: fins alike, one beside the other along their thin side. Those that cross are marked. */
export function withStacks(all: readonly Body[]): Body[] {
  const bodies = withCrossed(all),
    out: Body[] = [],
    like = new Map<string, Body[]>();
  for (const b of bodies) {
    if (!isFin(b)) {
      out.push(b);
      continue;
    }
    const size = [0, 1, 2].map((k) => at(b.hi, k) - at(b.lo, k)),
      thin = size.indexOf(Math.min(...size)),
      ends = [0, 1, 2].flatMap((k) => (k === thin ? [] : [at(b.lo, k), at(b.hi, k)])),
      key = [b.part, b.copy, thin, ...ends.map((e) => Math.round(e / 20))].join(' ');
    like.set(key, [...(like.get(key) ?? []), b]);
  }
  for (const [key, list] of like) {
    const thin = Number(key.split(' ')[2]);
    let run: Body[] = [];
    const end = (): void => {
      const row = run.length < FINS ? null : joined(run);
      out.push(...(row ? [row] : run));
      run = [];
    };
    for (const b of list.toSorted((p, q) => at(p.lo, thin) - at(q.lo, thin))) {
      const last = run.at(-1);
      if (last && at(b.lo, thin) - at(last.hi, thin) > PITCH) {
        end();
      }
      run.push(b);
    }
    end();
  }
  return out;
}
