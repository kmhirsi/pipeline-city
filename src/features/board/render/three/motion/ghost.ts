// The depth of a part that fades (partfade.ts). A see-through part shows its insides: its faces blend in the order they are drawn. So a ghost of
// each solid mesh draws first, its depth alone and no colour: of the part, only the nearest face then passes, and it fades as one solid body.
import { InstancedMesh, Mesh } from 'three';
import type * as threeTypes from 'three';
import { isMesh, materialsOf } from '@/core/render/three/nodes';
import { NO_RAY } from '@/core/render/three/pick';

type Material = threeTypes.Material;
type Object3D = threeTypes.Object3D;

/** The order of a ghost while its part fades: after the see-through things behind it (the board's print), which it must not cut. */
const GHOST_ORDER = 900;
/** The order of the part itself, after its ghost. */
export const PART_ORDER = 901;

/** Does this material hide what is behind it (it draws solid and writes its depth)? */
const solid = (m: Material): boolean => !m.transparent && m.depthWrite && m.colorWrite;

/** The depth-only twin of a material: the same program as its see-through copy (`transparent` is in a program's key, `colorWrite` is not). */
function depthOnly(copy: Material, was: Material): Material {
  const g = copy.clone();
  // oxlint-disable-next-line typescript/unbound-method -- the twin calls the hook as its own method; a bound one would change the program key, which reads the hook's source
  g.onBeforeCompile = copy.onBeforeCompile;
  // oxlint-disable-next-line typescript/unbound-method -- the same
  g.customProgramCacheKey = copy.customProgramCacheKey;
  if (copy.defines) {
    g.defines = { ...copy.defines };
  }
  g.colorWrite = false;
  g.transparent = true;
  g.depthWrite = solid(was);
  // (a lid the zoom takes away writes no depth: `fadeTree` reads this look, as it does on the part's own materials)
  g.userData['base'] = { opacity: 1, transparent: true, depthWrite: g.depthWrite };
  return g;
}

/** A mesh that draws what `o` draws, with `material`. */
function twin(o: Mesh, material: Material | Material[]): Mesh {
  if (!(o instanceof InstancedMesh)) {
    return new Mesh(o.geometry, material);
  }
  const t = new InstancedMesh(o.geometry, material, 0);
  t.instanceMatrix = o.instanceMatrix;
  t.instanceColor = o.instanceColor;
  t.count = o.count;
  return t;
}

/** The ghosts of a part's meshes, made on the first frame that needs them. */
export class Ghosts {
  private readonly made: { ghost: Mesh; mats: Material[] }[] = [];

  /** Stand a ghost in `o` (its materials were `was`, and are its fade's copies now). None for a mesh with no solid material. */
  add(o: Object3D, was: Material | Material[]): void {
    const olds = Array.isArray(was) ? was : [was];
    if (!isMesh(o) || !olds.some((m) => solid(m))) {
      return;
    }
    const copies = materialsOf(o),
      mats = olds.map((m, i) => depthOnly(copies[i] ?? m, m)),
      ghost = twin(o, Array.isArray(was) ? mats : (mats[0] ?? was));
    ghost.renderOrder = GHOST_ORDER;
    ghost.castShadow = false;
    ghost.receiveShadow = false;
    ghost.frustumCulled = o.frustumCulled;
    ghost.layers.mask = o.layers.mask;
    ghost.raycast = NO_RAY;
    ghost.visible = false;
    o.add(ghost);
    this.made.push({ ghost, mats });
  }

  get size(): number {
    return this.made.length;
  }

  show(on: boolean): void {
    for (const x of this.made) {
      x.ghost.visible = on;
    }
  }

  /** The ghosts go (their geometry is the meshes' own: it stays). */
  end(): void {
    for (const x of this.made) {
      x.ghost.removeFromParent();
      for (const m of x.mats) {
        m.dispose();
      }
    }
    this.made.length = 0;
  }
}
