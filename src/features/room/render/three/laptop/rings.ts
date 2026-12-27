// The laptop's solids (`body.ts`): a plate with round corners as a stack of outlines, each at its height and drawn in by its inset, so an
// edge has the profile a milled part has (a bright chamfer over an upright side over a round belly). Pure geometry; millimetres.
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';

/** A plate's outline: its size, the radius of its corners, and its middle. */
export interface Plate {
  w: number;
  d: number;
  r: number;
  x?: number;
  z?: number;
}
/** One outline of a stack: its height, how far it is drawn in, and how deep the finger's scoop in its front edge goes. */
export interface Ring {
  y: number;
  inset?: number;
  scoop?: number;
}
type P2 = readonly [x: number, z: number];

/** The scoop's half width, and its points along the front edge. */
const SCOOP_W = 30,
  SCOOP_STEPS = 12;

/** The front edge's points across the scoop, east to west: deepest in the middle, flush at its ends. */
const scoopEdge = (z: number, deep: number): P2[] =>
  Array.from({ length: SCOOP_STEPS + 1 }, (_, i) => {
    const t = 1 - (2 * i) / SCOOP_STEPS;
    return [t * SCOOP_W, z - deep * (1 - t * t) ** 2];
  });

/** The outline at `ring`: its corners in `seg` steps, from the east side round by the front. */
export function outline({ w, d, r, x = 0, z = 0 }: Plate, { inset = 0, scoop }: Ring, seg: number): P2[] {
  const k = Math.max(0.05, r - inset),
    hx = w / 2 - inset - k,
    hz = d / 2 - inset - k;
  const corner = (sx: number, sz: number, from: number): P2[] =>
    Array.from({ length: seg + 1 }, (_, i) => {
      const a = from + (Math.PI / 2) * (i / seg);
      return [x + sx * hx + k * Math.cos(a), z + sz * hz + k * Math.sin(a)];
    });
  return [
    ...corner(1, 1, 0),
    ...(scoop === undefined ? [] : scoopEdge(z + d / 2 - inset, scoop)),
    ...corner(-1, 1, Math.PI / 2),
    ...corner(-1, -1, Math.PI),
    ...corner(1, -1, 1.5 * Math.PI),
  ];
}

/** Triangles put together, three points each. */
class Facets {
  private readonly at: number[] = [];

  /** The band between two outlines of one count, the upper one second; `inward`: it is a well's wall, seen from inside. */
  band(
    low: readonly P2[],
    high: readonly P2[],
    { y0, y1, inward = false }: { y0: number; y1: number; inward?: boolean },
  ): void {
    for (const [i, a] of low.entries()) {
      const j = (i + 1) % low.length,
        b = must(low[j], 'outline point'),
        c = must(high[j], 'outline point'),
        d = must(high[i], 'outline point');
      const quad = [
        [a, y0],
        [d, y1],
        [c, y1],
        [a, y0],
        [c, y1],
        [b, y0],
      ] as const;
      for (const [p, y] of inward ? quad.toReversed() : quad) {
        this.at.push(p[0], y, p[1]);
      }
    }
  }

  /** The flat face inside an outline, less its holes; `down`: it is seen from below. */
  face(
    rim: readonly P2[],
    y: number,
    { holes = [], down = false }: { holes?: readonly P2[][]; down?: boolean } = {},
  ): void {
    const flat = (ps: readonly P2[]): Vector2[] => ps.map(([px, pz]) => new Vector2(px, pz)),
      contour = flat(rim),
      cuts = holes.map((h) => flat(h));
    const all = [contour, ...cuts].flat();
    for (const tri of ShapeUtils.triangulateShape(contour, cuts)) {
      const [a, b, c] = tri.map((i) => must(all[i], 'face point'));
      if (!a || !b || !c) {
        continue;
      }
      const up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) > 0;
      for (const p of up === down ? [a, c, b] : [a, b, c]) {
        this.at.push(p.x, y, p.y);
      }
    }
  }

  geometry(): threeTypes.BufferGeometry {
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(this.at, 3));
  }
}

/** What a stack leaves open: the holes in its top, and whether its underside is drawn. */
interface Open {
  seg: number;
  holes?: readonly P2[][];
  under?: boolean;
}

/** A plate from its outlines, lowest first, shut by a flat top. */
export function stack(
  p: Plate,
  rings: readonly Ring[],
  { seg, holes = [], under = false }: Open,
): threeTypes.BufferGeometry {
  const f = new Facets(),
    outlines = rings.map((r) => ({ y: r.y, rim: outline(p, r, seg) }));
  for (const [i, high] of outlines.entries()) {
    const low = outlines[i - 1];
    if (low) {
      f.band(low.rim, high.rim, { y0: low.y, y1: high.y });
    } else if (under) {
      f.face(high.rim, high.y, { down: true });
    }
  }
  const top = must(outlines.at(-1), 'top outline');
  f.face(top.rim, top.y, { holes });
  return f.geometry();
}

/** A well cut in a flat face at `y`: its wall and its floor `deep` under it. */
export function well(
  rim: readonly P2[],
  y: number,
  deep: number,
): { wall: threeTypes.BufferGeometry; floor: threeTypes.BufferGeometry } {
  const wall = new Facets(),
    floor = new Facets();
  wall.band(rim, rim, { y0: y - deep, y1: y, inward: true });
  floor.face(rim, y - deep);
  return { wall: wall.geometry(), floor: floor.geometry() };
}
