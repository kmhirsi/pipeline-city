// The far PC's shape from the machine's triangles (docs/render/farpc.md "The shape"): what is seen of it from round it, as boxes and simplified bodies of `tris`
// triangles at the most, cut in flat pieces that each have a rectangle in one atlas. A worker runs it (`farjob.worker.ts`).
import { boxPieces, finePieces, rotorPieces, swatchPiece } from './charts';
import { meshOf } from './mesh';
import { groupsOf, pack } from './pack';
import { isString, planOf } from './plan';
import type * as planTypes from './plan';
import { seenOf } from './seen';
import { Shots } from './shots';
import { simplify } from './simplify';
import { normalOf, soupOf, wayOf } from './soup';
import type * as soupTypes from './soup';
import { withStacks } from './stacks';
import { at } from './types';
import type * as types from './types';

type Body = soupTypes.Body;
type Soup = soupTypes.Soup;

/** What fewer pixels than this of all the pictures (`seenOf`) show does not count as seen. */
const GLIMPSE = 6;
/** The most of the triangles that boxes and rotors may take. */
const BOXES = 0.6;
/** An edge whose loss costs less than this goes also when there is room for it. */
const CHEAP = 4e4;

/** What is seen of the plan: a face by its pixels, and of the other bodies each way that shows. */
interface Sight {
  faces: planTypes.Face[];
  /** The triangles of each fine body that can be seen. */
  fine: { body: Body; tris: number[] }[];
}

/** Is a body all in the case's box (what is outside it, a cord, is not in the pictures)? */
const inCase = (b: Body, job: types.ShapeJob): boolean =>
  [0, 1, 2].every((a) => at(b.lo, a) > at(job.lo, a) - 400 && at(b.hi, a) < at(job.hi, a) + 400);

const middle = ({ lo, hi }: types.ShapeJob): [number, number, number] => [
  (lo[0] + hi[0]) / 2,
  (lo[1] + hi[1]) / 2,
  (lo[2] + hi[2]) / 2,
];

/** What each triangle counts for: the body it is of (a picture counts for the box it lies on) and its way, or -1. */
function countsFor(soup: Soup, plan: planTypes.Plan, nth: ReadonlyMap<Body, number>): Int32Array {
  const who = new Int32Array(soup.tri.length / 3).fill(-1);
  for (const b of soup.bodies) {
    const i = nth.get(plan.paint.get(b) ?? b);
    if (i !== undefined) {
      for (const t of b.tris) {
        who[t] = 6 * i + wayOf(normalOf(soup, t));
      }
    }
  }
  return who;
}

function sightOf(soup: Soup, plan: planTypes.Plan, job: types.ShapeJob): Sight {
  const nth = new Map([...new Set([...plan.faces.map((f) => f.body), ...plan.fine])].map((b, i) => [b, i])),
    turning = new Set(plan.rotors.flat()),
    still = soup.bodies.flatMap((b) => (turning.has(b) ? [] : b.tris)),
    mid = middle(job),
    radius = Math.hypot(...[0, 1, 2].map((a) => at(job.hi, a) - at(job.lo, a))) / 2,
    seen = seenOf(
      {
        xyz: soup.xyz,
        tri: soup.tri,
        tris: still,
        who: countsFor(soup, plan, nth),
        both: (t) => job.parts[at(soup.part, t)]?.both === true,
        mid,
        radius,
      },
      6 * nth.size,
    ),
    pixels = (b: Body, way: number): number => at(seen, 6 * (nth.get(b) ?? 0) + way);
  return {
    // (a light is thinner than a pixel of those pictures, and still a line on the screen)
    faces: plan.faces.filter((f) => f.light || pixels(f.body, f.way) >= GLIMPSE || !inCase(f.body, job)),
    fine: plan.fine.flatMap((body) => {
      const tris = inCase(body, job)
        ? body.tris.filter((t) => pixels(body, wayOf(normalOf(soup, t))) >= GLIMPSE)
        : body.tris;
      return tris.length > 0 ? [{ body, tris }] : [];
    }),
  };
}

/** The fine bodies as one mesh with fewer triangles; and, of each corner, the body it is of. */
function simplified(
  soup: Soup,
  fine: Sight['fine'],
  most: number,
): { body: Body; mesh: ReturnType<typeof simplify> }[] {
  const owner = new Map<number, number>(),
    ids = new Map<number, number>(),
    xyz: number[] = [],
    tri: number[] = [];
  for (const [i, f] of fine.entries()) {
    for (const t of f.tris) {
      for (let c = 0; c < 3; c++) {
        const v = at(soup.tri, 3 * t + c);
        let id = ids.get(v);
        if (id === undefined) {
          id = ids.size;
          ids.set(v, id);
          owner.set(id, i);
          xyz.push(at(soup.xyz, 3 * v), at(soup.xyz, 3 * v + 1), at(soup.xyz, 3 * v + 2));
        }
        tri.push(id);
      }
    }
  }
  if (tri.length === 0) {
    return [];
  }
  const m = simplify({ xyz: Float64Array.from(xyz), tri: Int32Array.from(tri) }, most, CHEAP),
    by = new Map<number, number[]>();
  for (let t = 0; t < m.tri.length; t += 3) {
    const o = owner.get(at(m.tri, t)) ?? 0,
      list = by.get(o) ?? [];
    list.push(at(m.tri, t), at(m.tri, t + 1), at(m.tri, t + 2));
    by.set(o, list);
  }
  return [...by].flatMap(([o, list]) => {
    const body = fine[o]?.body;
    return body ? [{ body, mesh: { xyz: m.xyz, tri: Int32Array.from(list) } }] : [];
  });
}

const area = (f: planTypes.Face): number => (f.u1 - f.u0) * (f.v1 - f.v0);

/** The boxes that fit in their share of the triangles, the most seen first; the rest are pictures on what is behind them. */
function boxesOf(faces: planTypes.Face[], most: number): { faces: planTypes.Face[]; over: Body[] } {
  if (2 * faces.length <= most) {
    return { faces, over: [] };
  }
  const kept = new Set(faces.toSorted((a, b) => area(b) - area(a)).slice(0, most >> 1)),
    has = new Set([...kept].map((f) => f.body));
  return {
    faces: faces.filter((f) => kept.has(f)),
    over: [...new Set(faces.flatMap((f) => (has.has(f.body) ? [] : [f.body])))],
  };
}

/** The far PC's shape. */
export function runFarJob(job: types.ShapeJob): types.ShapeOut {
  const t0 = performance.now(),
    soup = soupOf(job.parts),
    bodies = withStacks(soup.bodies),
    plan = planOf(bodies, job),
    sight = sightOf({ ...soup, bodies }, plan, job),
    { faces, over } = boxesOf(sight.faces, Math.floor(job.tris * BOXES)),
    turning = plan.rotors.flatMap((blades, i) => {
      const r = job.rotors[i];
      return r ? rotorPieces(blades, r, i) : [];
    }),
    boxes = boxPieces(faces, job.parts),
    fine = simplified(soup, sight.fine, job.tris - 2 * boxes.length - 2 * turning.length),
    pieces = [
      ...boxes,
      ...turning,
      ...fine.flatMap(({ body, mesh }) => (isString(body) ? [swatchPiece(mesh, [body])] : finePieces(mesh, [body]))),
    ],
    groups = groupsOf(pieces),
    { rects, scale } = pack(groups, job.atlas),
    shots = new Shots(soup, job.parts, [...plan.paint.keys(), ...over]);
  const charts = rects.map((c, i) => {
    const g = groups[i];
    return g ? { ...c, shots: shots.of(g, c) } : c;
  });
  return {
    ...meshOf(groups, rects, job.atlas),
    charts,
    picks: Uint32Array.from(shots.picks),
    scale,
    stats: {
      read: bodies.length,
      kept: new Set(pieces.flatMap((p) => p.own)).size,
      boxes: boxes.length,
      fine: fine.length,
      ms: performance.now() - t0,
    },
  };
}
