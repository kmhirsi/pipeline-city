// The parts of a server that stand in rows (docs/render/rack.md "The cost"): what is at rest draws as copies of one model (`Copies`), and a model that is built again
// takes the shapes of the first (`mould`).
import { Group, InstancedMesh, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { withLow } from '@/core/render/three/geometry';
import { isMesh } from '@/core/render/three/nodes';
import { lowOf } from '@/core/render/three/palettemesh';
import type { Looks } from './kit';

/** What `make` builds, built once for one rack (its looks) and one tier of the part (`tiers.ts`). Each use takes a `clone` of it, which shares its shapes and its materials. */
export function mould<T>(make: (L: Looks, visual?: string) => T): (L: Looks, visual?: string) => T {
  const made = new WeakMap<Looks, Map<string | undefined, { of: T }>>();
  return (L, visual) => {
    const tiers = made.get(L) ?? new Map<string | undefined, { of: T }>(),
      first = tiers.get(visual) ?? { of: make(L, visual) };
    made.set(L, tiers);
    tiers.set(visual, first);
    return first.of;
  };
}

const AT = new Matrix4(),
  GONE = new Matrix4().makeScale(0, 0, 0);

/** Copies of one finished model, one at each spot, in the draws of one. `show` takes a copy out, for the part's own model. */
export class Copies {
  readonly root = new Group();
  /** A copy came or went since `moved` was asked. */
  private stale = false;
  private readonly sets: { mesh: threeTypes.InstancedMesh; each: Matrix4[] }[] = [];
  private readonly shown: boolean[];

  /** `model`: finished (`settled`), in the frame the spots are given in. */
  constructor(
    name: string,
    model: threeTypes.Object3D,
    private readonly spots: readonly Matrix4[],
  ) {
    this.root.name = name;
    this.shown = spots.map(() => false);
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (isMesh(o)) {
        this.take(o);
      }
    });
    for (const k of spots.keys()) {
      this.show(k, true);
    }
    this.stale = false;
  }

  /** A mesh of the model; one that is copies itself brings all of them to each spot. */
  private take(o: threeTypes.Mesh): void {
    const copies = o instanceof InstancedMesh ? o : null,
      turned = (g: threeTypes.BufferGeometry): threeTypes.BufferGeometry =>
        copies ? g : g.clone().applyMatrix4(o.matrixWorld),
      low = lowOf(o.geometry),
      full = turned(o.geometry),
      each = copies
        ? Array.from({ length: copies.count }, (_, i) => {
            const m = new Matrix4();
            copies.getMatrixAt(i, m);
            return m.premultiply(o.matrixWorld);
          })
        : [new Matrix4()],
      mesh = new InstancedMesh(
        low && !copies ? withLow(full, () => turned(low)) : full,
        o.material,
        each.length * this.spots.length,
      );
    mesh.castShadow = o.castShadow;
    mesh.receiveShadow = o.receiveShadow;
    this.sets.push({ mesh, each });
    this.root.add(mesh);
  }

  /** It is gone from what it stood in, for good. */
  dispose(): void {
    this.root.removeFromParent();
    for (const { mesh } of this.sets) {
      mesh.dispose();
    }
  }

  /** Did a copy come or go since the last time this was asked: the stand-ins of the set are old. */
  moved(): boolean {
    const was = this.stale;
    this.stale = false;
    return was;
  }

  show(k: number, on: boolean): void {
    const spot = this.spots[k];
    if (!spot || this.shown[k] === on) {
      return;
    }
    this.shown[k] = on;
    this.stale = true;
    for (const { mesh, each } of this.sets) {
      for (const [i, own] of each.entries()) {
        mesh.setMatrixAt(k * each.length + i, on ? AT.multiplyMatrices(spot, own) : GONE);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
}
