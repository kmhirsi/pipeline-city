// The rack's gear from afar (docs/render/rack.md "The gear"): one mesh of boxes and faces with their colour in the corners. Each device has its own stretch of it, so
// a device that is off its place leaves the mesh and shows its real model.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from 'three';
import { mm } from './parts';

type Ends = readonly [number, number];
type Face = 'east' | 'west' | 'top' | 'foot' | 'front' | 'rear';
/** A box (mm, the rack's frame) in one colour, `only` with the faces that an eye can meet. */
export interface FarBox {
  x: Ends;
  y: Ends;
  z: Ends;
  tone: number;
  only?: readonly Face[];
}

/** Each face: its way out, and its four corners, each as the ends that it takes of x, y and z (0 or 1), wound to be seen from outside. */
const FACES: Readonly<Record<Face, { out: readonly number[]; corners: string }>> = {
  east: { out: [1, 0, 0], corners: '101 100 110 111' },
  west: { out: [-1, 0, 0], corners: '000 001 011 010' },
  top: { out: [0, 1, 0], corners: '011 111 110 010' },
  foot: { out: [0, -1, 0], corners: '000 100 101 001' },
  front: { out: [0, 0, 1], corners: '001 101 111 011' },
  rear: { out: [0, 0, -1], corners: '100 000 010 110' },
};
const ALL: readonly Face[] = ['east', 'west', 'top', 'front', 'rear'];

export class FarBody {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  /** Each device's faces: its stretch of the corners. */
  private readonly parts: { key: string; faces: number }[];
  private away = '';

  constructor(devices: readonly { key: string; boxes: readonly FarBox[] }[]) {
    const pos: number[] = [],
      nrm: number[] = [],
      rgb: number[] = [],
      tone = new Color(),
      g = new BufferGeometry();
    this.parts = devices.map(({ key, boxes }) => {
      let faces = 0;
      for (const b of boxes) {
        tone.set(b.tone);
        for (const f of b.only ?? ALL) {
          const { out, corners } = FACES[f];
          faces++;
          for (const c of corners.split(' ')) {
            const [i = 0, j = 0, k = 0] = Array.from(c, Number);
            pos.push(mm(b.x[i] ?? 0), mm(b.y[j] ?? 0), mm(b.z[k] ?? 0));
            nrm.push(...out);
            rgb.push(tone.r, tone.g, tone.b);
          }
        }
      }
      return { key, faces };
    });
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(rgb), 3));
    this.mesh = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.52 }));
    this.mesh.name = 'rack gear from afar';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.index(new Set());
  }

  /** Leaves out the devices that stand off their place. */
  without(keys: ReadonlySet<string>): void {
    const away = [...keys].toSorted().join(' ');
    if (away !== this.away) {
      this.away = away;
      this.index(keys);
    }
  }

  private index(skip: ReadonlySet<string>): void {
    const idx: number[] = [];
    let f = 0;
    for (const { key, faces } of this.parts) {
      for (let k = f; k < f + faces && !skip.has(key); k++) {
        idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
      }
      f += faces;
    }
    this.mesh.geometry.setIndex(idx);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
