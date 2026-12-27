// The plugs of the rack's leads, near (docs/render/rack.md "The gear"): each kind and colour once as a model (`mains.ts`, `sfp.ts`, the PC's RJ45 and mains
// plugs), its copies as instances.
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three';
import { isMesh } from '@/core/render/three/nodes';
import { rj45Plug } from '../../rj45plug3d';
import { rj45Jack } from '../../plugspec3d';
import { swissPlug, swissReal } from '../../swissplug3d';
import type { PlugAt, PlugKind } from './lead';
import { LEAD_R, c13Plug, c14Plug } from './mains';
import { mm, settled } from './parts';
import { opticPlug } from './sfp';

/** A PC's plug: its frame's origin is where its cable leaves it, `l` off the mouth. */
function fromMouth({ body, l }: { body: Group; l: number }): Group {
  const g = new Group();
  body.position.z = l;
  g.add(body);
  return g;
}
const MODELS: Readonly<Record<Exclude<PlugKind, 'none'>, (tone: number) => Group>> = {
  c13: (tone) => c13Plug(tone).body,
  c14: (tone) => c14Plug(tone).body,
  rj45: (tone) => {
    const fit = rj45Jack(mm(1), mm(2.75), tone);
    return fromMouth(rj45Plug(fit));
  },
  optic: () => opticPlug().body,
  wall: (tone) => {
    const fit = swissReal(mm(LEAD_R), tone);
    return fromMouth(swissPlug(fit));
  },
};

const [X, Y, Z, AT] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
/** The matrix of a plug's frame in the rack's: its mouth at the origin, z out of the socket. */
export function plugMatrix({ at, out, up }: PlugAt, m = new Matrix4()): Matrix4 {
  Z.set(...out);
  Y.set(...up);
  X.crossVectors(Y, Z);
  AT.set(mm(at[0]), mm(at[1]), mm(at[2]));
  return m.makeBasis(X, Y, Z).setPosition(AT);
}

export class Plugs {
  readonly root = new Group();
  private readonly meshes: InstancedMesh[] = [];
  /** For each plug: the meshes of its kind, and its index in them. */
  private readonly slots: { meshes: InstancedMesh[]; k: number }[] = [];
  private readonly m = new Matrix4();

  constructor(plugs: readonly PlugAt[]) {
    this.root.name = 'rack plugs';
    const kinds = new Map<string, number[]>();
    for (const [i, p] of plugs.entries()) {
      const key = `${p.kind} ${p.tone}`;
      kinds.set(key, [...(kinds.get(key) ?? []), i]);
    }
    for (const list of kinds.values()) {
      const first = plugs[list[0] ?? 0];
      if (first && first.kind !== 'none') {
        const meshes = this.copies(settled(MODELS[first.kind](first.tone)), list.length);
        for (const [k, i] of list.entries()) {
          this.slots[i] = { meshes, k };
        }
      }
    }
    for (const [i, p] of plugs.entries()) {
      this.put(i, p);
    }
    this.done();
  }

  /** The model's meshes as instanced ones, each with its own place in the model baked in. */
  private copies(model: Group, n: number): InstancedMesh[] {
    const out: InstancedMesh[] = [];
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (isMesh(o)) {
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld),
          mesh = new InstancedMesh(g, o.material, n);
        mesh.renderOrder = o.renderOrder;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        out.push(mesh);
        this.root.add(mesh);
        this.meshes.push(mesh);
      }
    });
    return out;
  }

  /** The plug `i` stands there now. */
  put(i: number, p: PlugAt): void {
    const slot = this.slots[i];
    if (slot) {
      plugMatrix(p, this.m);
      for (const mesh of slot.meshes) {
        mesh.setMatrixAt(slot.k, this.m);
      }
    }
  }

  done(): void {
    for (const o of this.meshes) {
      o.instanceMatrix.needsUpdate = true;
      o.computeBoundingSphere();
    }
  }

  dispose(): void {
    for (const o of this.meshes) {
      o.geometry.dispose();
      o.dispose();
    }
  }
}
