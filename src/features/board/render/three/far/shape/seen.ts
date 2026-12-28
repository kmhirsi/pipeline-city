// Which triangles of the machine a player can see from round it (docs/render/farpc.md "The shape"): small pictures of it from many ways, each pixel with the number of
// the triangle it shows. What no picture shows is not in the far PC.
import { at } from './types';

/** The pictures: their side (pixels), and the ways they look from (turns round, and up or down: radians). A shelf's top board stands over the eye. */
const SIDE = 384,
  TURNS = 14,
  PITCHES = [-0.3, 0.1, 0.6];

/** Triangles (`tris`), three corners each, and what each counts for (`who`, -1: nothing). `both`: does it show from behind too? */
export interface SeenIn {
  xyz: Float32Array;
  tri: Uint32Array;
  tris: readonly number[];
  who: Int32Array;
  both: (t: number) => boolean;
  /** What the pictures hold: a middle and a radius. */
  mid: readonly [number, number, number];
  radius: number;
}

/** The camera of a picture: right, up, and back toward the eye. */
interface Eye {
  r: [number, number, number];
  u: [number, number, number];
  b: [number, number, number];
}

function eyes(): Eye[] {
  return PITCHES.flatMap((pitch) =>
    Array.from({ length: TURNS }, (_, i) => {
      const yaw = (i / TURNS) * 2 * Math.PI + 0.05,
        s = Math.sin(yaw),
        c = Math.cos(yaw),
        sp = Math.sin(pitch),
        cp = Math.cos(pitch);
      return { r: [c, 0, -s], u: [-s * sp, cp, -c * sp], b: [s * cp, sp, c * cp] } satisfies Eye;
    }),
  );
}

/** One picture: the depth of each pixel, and what it shows. */
interface Sheet {
  depth: Float32Array;
  ids: Int32Array;
}

/** The corners as a picture has them: across, up and toward the eye. */
type Flat = readonly [x: Float32Array, y: Float32Array, z: Float32Array];

/** Turns all the corners to the eye. */
function turn({ xyz, mid, radius }: SeenIn, { r, u, b }: Eye, [fx, fy, fz]: Flat): void {
  const k = SIDE / (2 * radius),
    [mx, my, mz] = mid;
  for (let i = 0; i < fx.length; i++) {
    const x = (xyz[3 * i] ?? 0) - mx,
      y = (xyz[3 * i + 1] ?? 0) - my,
      z = (xyz[3 * i + 2] ?? 0) - mz;
    fx[i] = (r[0] * x + r[1] * y + r[2] * z) * k + SIDE / 2;
    fy[i] = (u[0] * x + u[1] * y + u[2] * z) * k + SIDE / 2;
    fz[i] = b[0] * x + b[1] * y + b[2] * z;
  }
}

/** The first and the last pixel between the least and the greatest of three places. */
const span = (a: number, b: number, c: number): [number, number] => [
  Math.max(0, Math.ceil(Math.min(a, b, c) - 0.5)),
  Math.min(SIDE - 1, Math.floor(Math.max(a, b, c) - 0.5)),
];

/** A triangle to draw: its corners, what it counts for, and whether its back shows. */
interface Tri {
  corners: readonly [number, number, number];
  id: number;
  both: boolean;
}

/** Draws a triangle over what is farther. */
function draw([fx, fy, fz]: Flat, { depth, ids }: Sheet, { corners: [i, j, k], id, both }: Tri): void {
  const [ax, ay, za] = [at(fx, i), at(fy, i), at(fz, i)],
    [bx, by, zb] = [at(fx, j), at(fy, j), at(fz, j)],
    [cx, cy, zc] = [at(fx, k), at(fy, k), at(fz, k)],
    area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (area === 0 || (area < 0 && !both)) {
    return;
  }
  // (the back of a sheet looks the other way: `who` is six a body, a way and its opposite side by side)
  const mine = area < 0 && id >= 0 ? id ^ 1 : id,
    [x0, x1] = span(ax, bx, cx),
    [y0, y1] = span(ay, by, cy);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5,
        py = y + 0.5,
        a = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area,
        b = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area,
        c = 1 - a - b,
        d = a * za + b * zb + c * zc,
        n = y * SIDE + x;
      if (Math.min(a, b, c) >= 0 && d > at(depth, n)) {
        depth[n] = d;
        ids[n] = mine;
      }
    }
  }
}

/** How many pixels of the pictures each `who` has, together. A `who` is a body's number times six and the way it looks. */
export function seenOf(s: SeenIn, count: number): Float64Array {
  const seen = new Float64Array(count),
    sheet: Sheet = { depth: new Float32Array(SIDE * SIDE), ids: new Int32Array(SIDE * SIDE) },
    n = s.xyz.length / 3,
    flat: Flat = [new Float32Array(n), new Float32Array(n), new Float32Array(n)],
    both = s.tris.map((t) => s.both(t));
  for (const e of eyes()) {
    sheet.depth.fill(-Infinity);
    sheet.ids.fill(-1);
    turn(s, e, flat);
    for (const [i, t] of s.tris.entries()) {
      draw(flat, sheet, {
        corners: [at(s.tri, 3 * t), at(s.tri, 3 * t + 1), at(s.tri, 3 * t + 2)],
        id: s.who[t] ?? -1,
        both: both[i] ?? false,
      });
    }
    for (const id of sheet.ids) {
      if (id >= 0) {
        seen[id] = (seen[id] ?? 0) + 1;
      }
    }
  }
  return seen;
}
