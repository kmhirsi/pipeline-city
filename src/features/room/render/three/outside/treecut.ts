// The trees' meshes without what no eye sees (`seen.ts`): a crown over the roofs in front of it keeps the part that shows. The whole tree still
// casts its shadow, by a mesh that is in the scene for the sun alone (`casters.ts`) and shares the tree's places.
import { BufferGeometry } from 'three';
import type * as threeTypes from 'three';
import { casterMesh } from './casters';
import { Sweep } from './sweep';

/** Trees in meshes: each tree's ball, and where each one's indices (or vertices, with no index) start in each mesh, then the last one's end. */
export interface TreeRing {
  balls: readonly threeTypes.Sphere[];
  runs: readonly { mesh: threeTypes.Mesh; at: readonly number[] }[];
}

/** The indices of a mesh's triangles that reach `under` (a height a tree), and where each tree's start in them (then the end). */
function over({ mesh, at }: TreeRing['runs'][number], under: readonly number[]): { index: number[]; from: number[] } {
  const { index: whole } = mesh.geometry,
    pos = mesh.geometry.getAttribute('position'),
    index: number[] = [],
    from = [0];
  for (const [k, line] of under.entries()) {
    for (let v = at[k] ?? 0; v < (at[k + 1] ?? 0); v += 3) {
      const three = [v, v + 1, v + 2].map((i) => (whole ? whole.getX(i) : i));
      if (three.some((i) => pos.getY(i) >= line)) {
        index.push(...three);
      }
    }
    from.push(index.length);
  }
  return { index, from };
}

/**
 * Leaves in `ring`'s meshes only the triangles that reach over `under` (m, for each tree in turn). Returns the meshes that still hold any, the
 * whole trees' casters, and the sweeps of both.
 */
export function cutTrees(
  { balls, runs }: TreeRing,
  under: readonly number[],
): { meshes: threeTypes.Mesh[]; casters: threeTypes.Mesh[]; sweeps: Sweep[] } {
  const cuts = runs.map((run) => ({ ...run, ...over(run, under) })),
    casts = cuts.map(({ mesh, at }) => {
      const geometry = new BufferGeometry()
        .setAttribute('position', mesh.geometry.getAttribute('position'))
        .setIndex(mesh.geometry.index);
      geometry.computeBoundingSphere();
      return casterMesh({ geometry, balls: [...balls], at: [...at] }, [mesh.material].flat()[0]?.side);
    });
  // (a tree with nothing left is no piece of the eye's sweep: its ball would stretch the run over the trees between)
  const left = under.flatMap((_, k) => (cuts.some(({ from }) => (from[k + 1] ?? 0) > (from[k] ?? 0)) ? [k] : [])),
    shown = cuts.filter(({ index }) => index.length > 0);
  for (const { mesh, index } of shown) {
    mesh.geometry.setIndex(index);
  }
  const eye = new Sweep(
    balls.filter((_, k) => left.includes(k)),
    shown.map(({ mesh, index, from }) => ({ mesh, at: [...left.map((k) => from[k] ?? 0), index.length] })),
    'eye',
  );
  return {
    meshes: shown.map(({ mesh }) => mesh),
    casters: casts.map((c) => c.mesh),
    sweeps: [eye, ...casts.map((c) => c.sweep)],
  };
}
