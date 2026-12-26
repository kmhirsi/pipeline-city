// The trees without what no eye sees: the eye's meshes keep what reaches over each tree's line, the sun's keep it all.
import { assert, describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { ballOf } from './sweep';
import { cutTrees } from './treecut';

/** Two triangles a tree, one from the ground to 1 m and one from 4 m to 5 m, at x = 0, 100 and 200. */
const PLACES = new Float32Array(
  [0, 100, 200].flatMap((x) => [0, 4].flatMap((y) => [x, y, 0, x + 1, y, 0, x, y + 1, 0])),
);

/** Three such trees in one mesh, with an index or without. */
function wood(indexed: boolean) {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(PLACES, 3));
  if (indexed) {
    geometry.setIndex(Array.from({ length: 18 }, (_, i) => i));
  }
  const at = [0, 6, 12, 18];
  return {
    balls: at.slice(1).map((to) => ballOf(PLACES, to - 6, to)),
    runs: [{ mesh: new Mesh(geometry, new MeshBasicMaterial()), at }],
  };
}

const indexOf = (m: Mesh | undefined): number[] => [...(m?.geometry.index?.array ?? [])];
/** How many corners a geometry draws. */
const cornersOf = (g: BufferGeometry): number => g.index?.count ?? g.getAttribute('position').count;

describe('the cut trees', () => {
  it.each([true, false])('keep for the eye what reaches over their lines (indexed: %s)', (indexed) => {
    const { meshes } = cutTrees(wood(indexed), [-Infinity, 3, Infinity]);
    expect(indexOf(meshes[0])).toStrictEqual([0, 1, 2, 3, 4, 5, 9, 10, 11]);
  });

  it.each([true, false])('cast the shadow of the whole trees, from the same places (indexed: %s)', (indexed) => {
    const { meshes, casters } = cutTrees(wood(indexed), [-Infinity, 3, Infinity]),
      [mesh] = meshes,
      [caster] = casters;
    assert.exists(mesh);
    assert.exists(caster);
    expect(caster.geometry.getAttribute('position')).toBe(mesh.geometry.getAttribute('position'));
    expect(cornersOf(caster.geometry)).toBe(18);
    expect(caster.castShadow).toBe(true);
  });

  it('have no mesh for the eye when none of them shows, and still cast', () => {
    const { meshes, casters } = cutTrees(wood(true), [Infinity, Infinity, Infinity]);
    expect(meshes).toHaveLength(0);
    expect(casters).toHaveLength(1);
  });

  it('draw every tree left when nothing cuts them to a view', () => {
    const { meshes, sweeps } = cutTrees(wood(true), [Infinity, 3, -Infinity]);
    for (const s of sweeps) {
      s.cut();
    }
    expect(meshes[0]?.geometry.drawRange).toStrictEqual({ start: 0, count: 9 });
  });
});
