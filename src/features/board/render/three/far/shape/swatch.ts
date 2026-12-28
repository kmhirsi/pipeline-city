// Pieces of one colour (docs/render/farpc.md "The picture"): thin bent bodies, lit rings, and fins too thin for a picture, which the shader draws.
import { normal } from './charts';
import type * as chartTypes from './charts';
import { hoopMesh, meshOfBody } from './lights';
import type * as planTypes from './plan';
import type * as simplifyTypes from './simplify';
import { wayOf } from './soup';
import type * as soupTypes from './soup';
import { finsOf } from './stacks';
import { at, axisOf, LOOK, sides } from './types';
import type * as types from './types';

type Soup = soupTypes.Soup;
type Body = soupTypes.Body;

/** How far round its middle a swatch looks, in radii: a pattern gives its mean colour. (An empty part of it would take the colours of what is next to it in the atlas.) */
const WIDE = 4;

/** The place on a mesh to take a colour from: the middle of the circle in its largest triangle, that circle's radius, and the way it looks. */
function sample(m: simplifyTypes.Mesh): { mid: number[]; radius: number; way: types.Way } {
  let best: { mid: number[]; radius: number; way: types.Way } = { mid: [0, 0, 0], radius: 0, way: 4 };
  for (let t = 0; 3 * t < m.tri.length; t++) {
    const p = [0, 1, 2].map((c) => [0, 1, 2].map((a) => at(m.xyz, 3 * at(m.tri, 3 * t + c) + a))),
      far = (i: number, j: number): number => Math.hypot(...[0, 1, 2].map((a) => (p[i]?.[a] ?? 0) - (p[j]?.[a] ?? 0))),
      len = [far(1, 2), far(2, 0), far(0, 1)],
      round = at(len, 0) + at(len, 1) + at(len, 2),
      n = normal(m, t),
      radius = Math.hypot(...n) / Math.max(1e-6, round);
    if (radius > best.radius) {
      const part = (c: number, a: number): number => (at(len, c) * (p[c]?.[a] ?? 0)) / round,
        mid = [0, 1, 2].map((a) => part(0, a) + part(1, a) + part(2, a));
      best = { mid, radius, way: wayOf(n) };
    }
  }
  return best;
}

/** A mesh in the colour of `own`. It is taken where the body itself is: the mesh with fewer triangles lies a little off it. */
function plain(soup: Soup, m: simplifyTypes.Mesh, own: Body): chartTypes.Piece {
  const { mid, radius, way } = sample(meshOfBody(soup, own)),
    [a, b] = sides(way),
    ends = (k: number): [number, number] => [
      Math.max(at(own.lo, k), at(mid, k) - radius * WIDE),
      Math.min(at(own.hi, k), at(mid, k) + radius * WIDE),
    ],
    z = at(mid, axisOf(way));
  return {
    way,
    xyz: m.xyz,
    tris: [...m.tri],
    own: [own],
    lamp: 0,
    look: LOOK.swatch,
    rotor: 0,
    u: ends(a),
    v: ends(b),
    z: [z - radius * WIDE, z + radius],
  };
}

/** A thin bent body (a cable, a hose) as one piece of one colour: at its width a picture of it is a few pixels, and its many bends would take most of the atlas. */
export const swatchPiece = (soup: Soup, m: simplifyTypes.Mesh, own: Body): chartTypes.Piece => plain(soup, m, own);

/** A lit ring, with its lamp. */
export const hoopPiece = (soup: Soup, own: Body, lamp: number): chartTypes.Piece => ({
  ...plain(soup, hoopMesh(soup, own), own),
  lamp,
  alone: true,
});

/** Fins thinner than this lose most of themselves in a picture; a stack shorter than `LONG` is too small to show it. */
const HAIR = 12,
  LONG = 700;

/** Does the shader draw the fins on this face? */
export function isCombed({ body, way }: planTypes.Face): boolean {
  const f = finsOf(body);
  return (
    f !== null &&
    f.thick < HAIR &&
    f.axis !== axisOf(way) &&
    Math.max(...[0, 1, 2].map((a) => at(body.hi, a) - at(body.lo, a))) > LONG
  );
}

/** A face of a stack of thin fins, in the colour of a fin. */
export function combPiece(soup: Soup, box: chartTypes.Piece, { body, deep }: planTypes.Face): chartTypes.Piece {
  const [first] = body.fins ?? [],
    { start, pitch, thick } = finsOf(body) ?? { start: 0, pitch: 1, thick: 1 },
    mesh = { xyz: Float64Array.from(box.xyz), tri: Int32Array.from(box.tris) };
  return {
    ...plain(soup, mesh, first ?? body),
    look: LOOK.comb,
    fins: [start, pitch, thick / pitch, deep / pitch],
  };
}
