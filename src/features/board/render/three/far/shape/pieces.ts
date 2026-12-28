// All the pieces of the body (docs/render/farpc.md "The shape"): the faces of the boxes, the rotors, the lit rings and the simplified bodies.
import { boxPieces, finePieces, rotorPieces } from './charts';
import type * as chartTypes from './charts';
import { isSpark } from './lights';
import { isString } from './plan';
import type * as planTypes from './plan';
import type * as simplifyTypes from './simplify';
import type * as soupTypes from './soup';
import { combPiece, hoopPiece, isCombed, swatchPiece } from './swatch';
import { at, axisOf, signOf } from './types';
import type * as types from './types';

/**
 * The face of a small light with the four sides that hang on it, in the same picture. A light is about a pixel large: without its sides some of a row would miss
 * their pixels, and a face made larger for them would light others.
 */
function sparkPiece(p: chartTypes.Piece, deep: number): chartTypes.Piece {
  const size = p.xyz.length,
    n = size / 3,
    a = axisOf(p.way),
    // (the face's corners, and the same ones at the light's back)
    xyz = Array.from({ length: 2 * size }, (_, i) =>
      i >= size && i % 3 === a ? at(p.xyz, i % size) - signOf(p.way) * deep : at(p.xyz, i % size),
    ),
    edges = p.tris.map((v, i) => [v, at(p.tris, i % 3 === 2 ? i - 2 : i + 1)] as const),
    outer = edges.filter(([v, w]) => !edges.some(([x, y]) => x === w && y === v));
  return {
    ...p,
    xyz,
    tris: [...p.tris, ...outer.flatMap(([v, w]) => [w, v, v + n, w, v + n, w + n])],
  };
}

/** The piece of a box's face: a small light has its sides, and a stack of thin fins is drawn by the shader. */
function facePiece(soup: soupTypes.Soup, p: chartTypes.Piece, f: planTypes.Face): chartTypes.Piece {
  if (f.light && isSpark(f.body)) {
    return sparkPiece(p, f.deep);
  }
  return isCombed(f) ? combPiece(soup, p, f) : p;
}

/** The pieces whose triangles are known before the rest is simplified: `faces` of the plan's boxes, its rotors and its rings. */
export function madePieces(
  soup: soupTypes.Soup,
  job: types.ShapeJob,
  { plan, faces }: { plan: planTypes.Plan; faces: readonly planTypes.Face[] },
): chartTypes.Piece[] {
  const boxes = boxPieces(faces, job.parts).map((p, i) => {
      const f = faces[i];
      return f ? facePiece(soup, p, f) : p;
    }),
    turning = plan.rotors.flatMap((blades, i) => {
      const r = job.rotors[i];
      return r ? rotorPieces(blades, r, i) : [];
    });
  return [...boxes, ...turning, ...plan.hoops.map((b) => hoopPiece(soup, b, job.parts[b.part]?.lamp ?? 0))];
}

/** The pieces of one simplified body: a thin bent one has one colour. */
export const bodyPieces = (
  soup: soupTypes.Soup,
  { body, mesh }: { body: soupTypes.Body; mesh: simplifyTypes.Mesh },
): chartTypes.Piece[] => (isString(body) ? [swatchPiece(soup, mesh, body)] : finePieces(mesh, [body]));
