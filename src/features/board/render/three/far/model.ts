// A far PC as it draws (docs/render/farpc.md): one body, one glass and one glow, each once for all the PCs of the same parts, with a row of state for each PC.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type * as threeTypes from 'three';
import { seeThrough } from '@/core/render/three/pick';
import type { Atlas } from './atlas';
import { bodyDepth, bodyLook } from './look';
import { at, signOf } from './shape/types';
import type * as shapeTypes from './shape/types';

/** The most PCs of one kind: the places of the room (docs/ROOM_PLACES.md). */
const MOST = 20;

/** The state of one PC: 0 to 1 each, the fans' angle (radians), the strip's light. */
export interface Row {
  on: number;
  angle: number;
  error: number;
  disk: number;
  /** How fast the fans turn: their lights are as bright. */
  fans: number;
  strip: Color;
  /** How far the far PC has come in. */
  shown: number;
  /** The light on the case's far panel (`stillglow.ts`). */
  glow: Color;
}

export const newRow = (): Row => ({
  on: 0,
  angle: 0,
  error: 0,
  disk: 0,
  fans: 0,
  strip: new Color(0),
  shown: 0,
  glow: new Color(0),
});

/** The body's geometry: its corners in a few bytes each. */
function bodyGeometry(s: shapeTypes.ShapeOut, rotors: readonly shapeTypes.ShapeRotor[]): BufferGeometry {
  const g = new BufferGeometry(),
    n = s.pos.length / 3,
    hub = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    const rotor = rotors[at(s.kind, 4 * i + 3) - 1];
    if (rotor) {
      hub.set([...rotor.mid, signOf(rotor.way)], 4 * i);
    }
  }
  g.setAttribute('position', new BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new BufferAttribute(s.normal, 3, true));
  g.setAttribute(
    'aUv',
    new BufferAttribute(
      Uint16Array.from(s.uv, (v) => Math.round(v * 65_535)),
      2,
      true,
    ),
  );
  g.setAttribute('aKind', new BufferAttribute(s.kind, 4));
  g.setAttribute('aHub', new BufferAttribute(hub, 4));
  g.setIndex(new BufferAttribute(n < 65_536 ? Uint16Array.from(s.index) : s.index, 1));
  return g;
}

const rowAttribute = (size: number): InstancedBufferAttribute =>
  new InstancedBufferAttribute(new Float32Array(size * MOST), size).setUsage(DynamicDrawUsage);
const lightAttribute = (): InstancedBufferAttribute =>
  new InstancedBufferAttribute(new Uint32Array(4 * MOST), 4).setUsage(DynamicDrawUsage);

const DARK = new Color(0),
  NOWHERE = new Matrix4().makeScale(0, 0, 0);

/** What a model is made of. */
export interface FarParts {
  shape: shapeTypes.ShapeOut;
  rotors: readonly shapeTypes.ShapeRotor[];
  atlas: Atlas;
  /** The case's window, in the machine's space. */
  glass: { geometry: BufferGeometry; material: threeTypes.Material } | null;
  /** The sheet of light in the case, in the machine's space. */
  glow: { geometry: BufferGeometry; material: threeTypes.Material };
  /** The case: its least and its greatest corner. */
  lo: readonly [number, number, number];
  hi: readonly [number, number, number];
}

/** How far a part of the case stands out of its box. */
const OUT = 400;

/** The body in the case alone, for the outline (no cord out of it). It has the body's own corners. */
function caseOnly(g: BufferGeometry, { lo, hi }: Pick<FarParts, 'lo' | 'hi'>): BufferGeometry {
  const out = new BufferGeometry(),
    pos = g.getAttribute('position'),
    all = [...(g.index?.array ?? [])],
    inside = (v: number): boolean =>
      [0, 1, 2].every((a) => pos.getComponent(v, a) > at(lo, a) - OUT && pos.getComponent(v, a) < at(hi, a) + OUT);
  out.setAttribute('position', pos);
  out.setIndex(all.filter((_, i) => [0, 1, 2].every((c) => inside(at(all, i - (i % 3) + c)))));
  return out;
}
export class FarModel {
  readonly root = new Group();
  readonly body: InstancedMesh;
  private readonly glass: InstancedMesh | null;
  private readonly glow: InstancedMesh;
  private readonly state = rowAttribute(4);
  private readonly strip = rowAttribute(4);
  private readonly fans = rowAttribute(1);
  /** The room's light on each PC at a wall (`pclight.ts`): along x, y and z. */
  private readonly light = { aLightX: lightAttribute(), aLightY: lightAttribute(), aLightZ: lightAttribute() };
  /** Of each place: the PC that has it stands at this matrix; null: it is free. */
  private readonly slots: (Matrix4 | null)[] = [];
  private marking: { geometry: BufferGeometry; material: MeshBasicMaterial } | null = null;
  /** What the outline draws round, by place. */
  private readonly marks: Mesh[] = [];

  constructor(private readonly parts: FarParts) {
    const { shape, atlas, glass, glow } = parts,
      g = bodyGeometry(shape, parts.rotors);
    g.setAttribute('aState', this.state);
    g.setAttribute('aStrip', this.strip);
    g.setAttribute('aFans', this.fans);
    for (const [name, list] of Object.entries(this.light)) {
      g.setAttribute(name, list);
    }
    this.body = new InstancedMesh(g, bodyLook(atlas.textures, [parts.lo[1], parts.hi[1]]), MOST);
    this.body.customDepthMaterial = bodyDepth(atlas.textures);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.glass = glass && new InstancedMesh(glass.geometry, glass.material, MOST);
    this.glow = new InstancedMesh(glow.geometry, glow.material, MOST);
    this.root.name = 'far PC';
    for (const m of this.meshes) {
      m.count = 0;
      seeThrough(m);
      this.root.add(m);
    }
    // (made now: its program has a colour a copy)
    this.glow.setColorAt(0, DARK);
  }

  private get meshes(): InstancedMesh[] {
    return [this.body, ...(this.glass ? [this.glass] : []), this.glow];
  }

  /** Texels of its pictures a unit: how near it may be seen (`world/far.ts`). */
  get scale(): number {
    return this.parts.shape.scale;
  }

  /** The width of its pictures (texels). */
  get side(): number {
    return this.parts.atlas.side;
  }

  /** The triangles of one PC. */
  get tris(): number {
    let n = 0;
    for (const { geometry: g } of this.meshes) {
      n += (g.index?.count ?? g.getAttribute('position').count) / 3;
    }
    return n;
  }

  /** A place in the copies for a PC that stands at `matrix`: its number. Its glass and its glow wait (`close`). */
  add(matrix: threeTypes.Matrix4): number {
    const free = this.slots.indexOf(null),
      slot = free === -1 ? this.slots.length : free;
    if (slot >= MOST) {
      throw new Error('far PC: no place for one more');
    }
    this.slots[slot] = matrix.clone();
    this.stand(slot, false);
    return slot;
  }

  /** The PC of this place stands at `matrix` from now on. */
  move(slot: number, matrix: threeTypes.Matrix4, whole: boolean): void {
    this.slots[slot] = matrix.clone();
    this.stand(slot, whole);
  }

  /** The PC of this place goes: it draws no pixel until another takes the place. */
  remove(slot: number): void {
    this.slots[slot] = null;
    this.stand(slot, false);
    while (this.slots.at(-1) === null) {
      this.slots.pop();
    }
    this.count();
  }

  /** The PC in a place is all here (`whole`: the full machine is gone): its glass and its glow show. Two panes at once would shine twice. */
  close(slot: number, whole: boolean): void {
    this.stand(slot, whole);
  }

  /** Puts the three copies of a place where its PC stands. */
  private stand(slot: number, whole: boolean): void {
    const here = this.slots[slot] ?? NOWHERE;
    for (const m of this.meshes) {
      m.setMatrixAt(slot, whole || m === this.body ? here : NOWHERE);
      m.instanceMatrix.needsUpdate = true;
    }
    this.count();
  }

  private count(): void {
    for (const m of this.meshes) {
      m.count = this.slots.length;
      m.computeBoundingSphere();
    }
  }

  /** Does no PC use it? */
  get idle(): boolean {
    return this.slots.every((x) => x === null);
  }

  /** The PC in a place, for the outline: it is in no scene. */
  mark(slot: number): Mesh {
    const had = this.marks[slot],
      here = this.slots[slot];
    if (had && here) {
      had.matrixWorld.copy(here);
      return had;
    }
    this.marking ??= { geometry: caseOnly(this.body.geometry, this.parts), material: new MeshBasicMaterial() };
    const mesh = new Mesh(this.marking.geometry, this.marking.material);
    mesh.matrixWorld.copy(here ?? NOWHERE);
    this.marks[slot] = mesh;
    return mesh;
  }

  /** The state of the PC in a place. */
  set(slot: number, r: Row): void {
    this.state.setXYZW(slot, r.on, r.angle, r.error, r.disk);
    this.strip.setXYZW(slot, r.strip.r, r.strip.g, r.strip.b, r.shown);
    this.fans.setX(slot, r.fans);
    for (const list of [this.state, this.strip, this.fans]) {
      list.needsUpdate = true;
    }
    this.glow.setColorAt(slot, r.glow);
    if (this.glow.instanceColor) {
      this.glow.instanceColor.needsUpdate = true;
    }
  }

  /** The light that comes to the PC in a place from its six sides (packed, `pclight.ts`); null: it has the probe's, as on the desk and the bench. */
  setLight(slot: number, sides: ArrayLike<number> | null): void {
    for (const [axis, list] of Object.values(this.light).entries()) {
      for (const k of [0, 1, 2, 3]) {
        list.setComponent(slot, k, sides?.[4 * axis + k] ?? 0);
      }
      list.needsUpdate = true;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.body.customDepthMaterial?.dispose();
    for (const m of this.meshes) {
      m.geometry.dispose();
      for (const x of [m.material].flat()) {
        x.dispose();
      }
      m.dispose();
    }
    this.marking?.geometry.dispose();
    this.marking?.material.dispose();
    this.parts.atlas.dispose();
  }
}
