// The body's mesh: every piece with corners of its own and its place in the atlas.
import type * as chartTypes from './charts';
import type * as packTypes from './pack';
import { normalOf } from './soup';
import { at, axisOf, isPlain, sides, signOf } from './types';
import type * as types from './types';

/** A light whose picture is under this wide is thin (texels). */
const NARROW = 8;

/** The round normal of each corner of a mesh. */
function roundNormals({ xyz, tris }: chartTypes.Piece): Float64Array {
  const out = new Float64Array(xyz.length),
    mesh = { xyz: Float32Array.from(xyz), tri: Uint32Array.from(tris) };
  for (let t = 0; 3 * t < tris.length; t++) {
    const n = normalOf(mesh, t);
    for (let c = 0; c < 3; c++) {
      for (let a = 0; a < 3; a++) {
        const i = 3 * at(tris, 3 * t + c) + a;
        out[i] = at(out, i) + at(n, a);
      }
    }
  }
  return out;
}

/** The lists the mesh of all pieces grows in. */
interface Lists {
  pos: number[];
  uv: number[];
  normal: number[];
  kind: number[];
  index: number[];
  combs: types.Comb[];
}

/** Adds a piece with corners of its own. */
function addPiece(out: Lists, p: chartTypes.Piece, { c, atlas }: { c: types.Chart; atlas: number }): void {
  const ids = new Map<number, number>(),
    [a, b] = sides(p.way),
    round = isPlain(p.look) ? roundNormals(p) : null,
    ku = c.w / Math.max(1e-6, c.u1 - c.u0),
    kv = c.h / Math.max(1e-6, c.v1 - c.v0),
    first = out.pos.length / 3,
    flat = [0, 0, 0];
  flat[axisOf(p.way)] = 127 * signOf(p.way);
  for (const v of p.tris) {
    let id = ids.get(v);
    if (id === undefined) {
      id = out.pos.length / 3;
      ids.set(v, id);
      const [x, y, z] = [at(p.xyz, 3 * v), at(p.xyz, 3 * v + 1), at(p.xyz, 3 * v + 2)];
      out.pos.push(x, y, z);
      if (round) {
        const n = [at(round, 3 * v), at(round, 3 * v + 1), at(round, 3 * v + 2)],
          k = 127 / Math.max(1e-9, Math.hypot(...n));
        out.normal.push(...n.map((e) => Math.round(e * k)));
        out.uv.push((c.x + c.w / 2) / atlas, (c.y + c.h / 2) / atlas);
      } else {
        out.normal.push(...flat);
        // (a thin light keeps its middle all across: from the side it is less than a pixel, which would take in the dark round its picture)
        out.uv.push(
          (c.x + (p.alone === true && c.w < NARROW ? c.w / 2 : (at(p.xyz, 3 * v + a) - c.u0) * ku)) / atlas,
          (c.y + (p.alone === true && c.h < NARROW ? c.h / 2 : (at(p.xyz, 3 * v + b) - c.v0) * kv)) / atlas,
        );
      }
      out.kind.push(p.way, p.lamp, p.look, p.rotor);
    }
    out.index.push(id);
  }
  if (p.fins) {
    out.combs.push({ first, count: ids.size, fins: p.fins });
  }
}

/** The mesh of all pieces. */
export function meshOf(
  groups: readonly packTypes.Group[],
  rects: readonly types.Chart[],
  atlas: number,
): Pick<types.ShapeOut, 'pos' | 'uv' | 'normal' | 'kind' | 'index' | 'combs'> {
  const out: Lists = { pos: [], uv: [], normal: [], kind: [], index: [], combs: [] };
  for (const [i, g] of groups.entries()) {
    const c = rects[i];
    for (const p of c ? g.pieces : []) {
      if (c) {
        addPiece(out, p, { c, atlas });
      }
    }
  }
  return {
    pos: Float32Array.from(out.pos),
    uv: Float32Array.from(out.uv),
    normal: Int8Array.from(out.normal),
    kind: Uint8Array.from(out.kind),
    index: Uint32Array.from(out.index),
    combs: out.combs,
  };
}
