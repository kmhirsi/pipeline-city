// The plugs of the rack's leads from afar (docs/render/rack.md "The gear"): each is one box in its colour, all of them one draw.
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import type { PlugAt, PlugKind } from './lead';
import { mm } from './parts';
import { plugMatrix } from './plugs';

/** Each kind's box (mm): across, up, and how far it stands out of its mouth. */
const SIZE: Readonly<Record<PlugKind, readonly [number, number, number]>> = {
  c13: [30, 22, 24],
  c14: [26, 20, 40],
  rj45: [11.6, 8, 22],
  rj45up: [11.6, 18, 14],
  optic: [13, 9, 44],
  wall: [28, 14, 44],
  none: [0, 0, 0],
};
const OPTIC = 0x3b_e3_ff;

export class FarPlugs {
  readonly mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private readonly m = new Matrix4();
  private readonly s = new Matrix4();

  constructor(plugs: readonly PlugAt[]) {
    const box = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
      tone = new Color();
    this.mesh = new InstancedMesh(box, new MeshStandardMaterial({ roughness: 0.6 }), plugs.length);
    this.mesh.name = 'rack plugs from afar';
    this.mesh.castShadow = true;
    for (const [i, p] of plugs.entries()) {
      this.mesh.setColorAt(i, tone.set(p.kind === 'optic' ? OPTIC : p.tone));
      this.put(i, p);
    }
    this.done();
  }

  put(i: number, p: PlugAt): void {
    const [w, h, d] = SIZE[p.kind];
    this.s.makeScale(mm(w), mm(h), mm(d));
    this.mesh.setMatrixAt(i, plugMatrix(p, this.m).multiply(this.s));
  }

  done(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
