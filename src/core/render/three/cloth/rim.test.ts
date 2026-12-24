import { describe, expect, it } from 'vitest';
import { freeEdges } from './bake';
import { num } from './num';
import { assemble } from './pattern';
import { emptyPart } from './recipe';
import type * as recipeTypes from './recipe';
import { addRim } from './rim';

type V3 = [number, number, number];

/** The three values of vertex `v` in `a`. */
const vec = (a: readonly number[], v: number): V3 => [num(a, 3 * v), num(a, 3 * v + 1), num(a, 3 * v + 2)];

/** How many of the part's triangles look the other way than their corners' normals. */
function inwardFaces({ position, normal, index }: recipeTypes.Part): number {
  let inward = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [num(index, t), num(index, t + 1), num(index, t + 2)],
      [pa, pb, pc] = [vec(position, a), vec(position, b), vec(position, c)],
      u: V3 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]],
      v: V3 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]],
      face: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let out = 0;
    for (const k of [a, b, c]) {
      const n = vec(normal, k);
      out += face[0] * n[0] + face[1] * n[1] + face[2] * n[2];
    }
    inward += out > 0 ? 0 : 1;
  }
  return inward;
}

describe('cloth rim', () => {
  it('winds its tube outward: each face looks the way its corners normals do', () => {
    const s = 100,
      m = assemble(
        {
          pieces: [
            {
              name: 'a',
              edges: [
                {
                  name: 'bottom',
                  pts: [
                    [0, 0],
                    [s, 0],
                  ],
                },
                {
                  name: 'right',
                  pts: [
                    [s, 0],
                    [s, s],
                  ],
                },
                {
                  name: 'top',
                  pts: [
                    [s, s],
                    [0, s],
                  ],
                },
                {
                  name: 'left',
                  pts: [
                    [0, s],
                    [0, 0],
                  ],
                },
              ],
              place: (x, y) => [x, y, 0],
            },
          ],
          seams: [],
          materials: ['c'],
        },
        20,
      );
    // the flat piece as it lies, its normal up out of its plane
    const pos = Float32Array.from(m.start),
      nrm = new Float32Array(3 * m.n);
    for (let i = 0; i < m.n; i++) {
      nrm[3 * i + 2] = 1;
    }
    const part = emptyPart();
    for (const loop of freeEdges(m)) {
      addRim(part, { m, pos, nrm, ao: null, tile: 100 }, { ...loop, radius: 3 });
    }
    expect(part.index.length).toBeGreaterThan(0);
    expect(inwardFaces(part)).toBe(0);
  });
});
