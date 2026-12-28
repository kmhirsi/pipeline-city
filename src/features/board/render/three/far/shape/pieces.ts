// All the pieces of the body (docs/render/farpc.md "The shape"): the faces of the boxes, the rotors, the lit rings and the simplified bodies.
import { boxPieces, finePieces, rotorPieces } from './charts';
import type * as chartTypes from './charts';
import { isString } from './plan';
import type * as planTypes from './plan';
import type * as simplifyTypes from './simplify';
import type * as soupTypes from './soup';
import { combPiece, hoopPiece, isCombed, swatchPiece } from './swatch';
import type * as types from './types';

/** The pieces whose triangles are known before the rest is simplified: `faces` of the plan's boxes, its rotors and its rings. */
export function madePieces(
  soup: soupTypes.Soup,
  job: types.ShapeJob,
  { plan, faces }: { plan: planTypes.Plan; faces: readonly planTypes.Face[] },
): chartTypes.Piece[] {
  const boxes = boxPieces(faces, job.parts).map((p, i) => {
      const f = faces[i];
      return f && isCombed(f) ? combPiece(soup, p, f) : p;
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
