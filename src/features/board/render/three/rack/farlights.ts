// The lights of all servers of a rack in one draw from afar (docs/render/rack.md, "From afar"): a copy of each server's own (`lamps.ts`), as squares. Each server
// still writes its own lights; this set reads them again when one wrote.
import { Color, InstancedMesh, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { lowOf } from '@/core/render/three/merge';
import { NO_RAY, UNDRAWN } from '@/core/render/three/pick';

const COPY = new Matrix4(),
  INTO = new Matrix4(),
  OWN = new Matrix4(),
  TONE = new Color();

/** What tells that a server wrote its lights or moved. */
const stampOf = (o: threeTypes.InstancedMesh): string =>
  [o.instanceMatrix.version, o.instanceColor?.version, ...o.matrixWorld.elements.slice(12, 15)].join(' ');

export class FarLights {
  private own: readonly threeTypes.InstancedMesh[] = [];
  private all: threeTypes.InstancedMesh | null = null;
  private stamp = '';
  private far = false;

  /** `root`: what the set hangs on. */
  constructor(private readonly root: threeTypes.Object3D) {}

  /** The servers have these lights now. */
  build(own: readonly threeTypes.InstancedMesh[]): void {
    const [head] = own,
      { far } = this;
    this.show(false);
    this.dispose();
    this.own = own;
    if (head) {
      let n = 0;
      for (const o of own) {
        n += o.instanceMatrix.count;
      }
      this.all = new InstancedMesh(lowOf(head.geometry) ?? head.geometry, head.material, n);
      this.all.name = 'rack lights from afar';
      this.all.frustumCulled = false;
      this.all.raycast = NO_RAY;
      this.all.layers.set(UNDRAWN);
      this.root.add(this.all);
    }
    this.show(far);
  }

  /** From afar (true) the one set draws, and the servers' own do not. */
  show(far: boolean): void {
    this.far = far;
    for (const o of this.own) {
      o.layers.set(far ? UNDRAWN : 0);
    }
    this.all?.layers.set(far ? 0 : UNDRAWN);
    this.follow();
  }

  /** The set as the servers' lights are now. World matrices set. */
  follow(): void {
    const { all, own } = this;
    if (!this.far || !all) {
      return;
    }
    const stamp = own.map((o) => stampOf(o)).join('|');
    if (stamp === this.stamp) {
      return;
    }
    this.stamp = stamp;
    INTO.copy(this.root.matrixWorld).invert();
    let n = 0;
    for (const o of own) {
      OWN.multiplyMatrices(INTO, o.matrixWorld);
      for (let i = 0; i < o.count; i++, n++) {
        o.getMatrixAt(i, COPY);
        all.setMatrixAt(n, COPY.premultiply(OWN));
        if (o.instanceColor) {
          o.getColorAt(i, TONE);
          all.setColorAt(n, TONE);
        }
      }
    }
    all.count = n;
    if (all.instanceColor) {
      all.instanceColor.needsUpdate = true;
    }
    all.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.all?.removeFromParent();
    this.all?.dispose();
    this.all = null;
    this.stamp = '';
  }
}
