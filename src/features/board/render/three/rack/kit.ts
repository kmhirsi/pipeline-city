// What the rack's models are built with: boxes and faces given in mm, and the merge of a finished part.
import { BoxGeometry, BufferAttribute, InstancedMesh, Matrix4, Mesh, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SEG, place, post, rectBox, withLow } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { glows, mergePaletteSteps, mergeStatic } from '@/core/render/three/merge';
import { TOUCH, mat } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { lowOf } from '@/core/render/three/palettemesh';
import { whole } from '@/core/render/three/steps';
import { mm } from './plan';
import { sameShapes } from './sameshape';

type Ends = readonly [number, number];
/** A box in mm: its ends along x, y (up) and z. */
export interface Block {
  x: Ends;
  y: Ends;
  z: Ends;
}

/** A face in mm (y up) as a layout rect in units (y down). */
export const face = ([x0, x1]: Ends, [y0, y1]: Ends): geometryTypes.RectLike => ({
  x: mm(x0),
  y: -mm(y1),
  w: mm(x1 - x0),
  h: mm(y1 - y0),
});

/** The corners of a rect in mm, for an outline or a hole (`shapeOf`). */
export const corners = ([x0, x1]: Ends, [y0, y1]: Ends): Vector2[] => {
  const [a, b, c, d] = [mm(x0), mm(x1), mm(y0), mm(y1)];
  return [new Vector2(a, c), new Vector2(b, c), new Vector2(b, d), new Vector2(a, d)];
};

/** A box, its edges rounded by `round` mm: one step a corner, a third of the triangles of the case's `softBox`, as a rack has hundreds of them. */
export function block({ x, y, z }: Block, m: threeTypes.Material, round = 0): threeTypes.Mesh {
  if (round <= 0) {
    return rectBox(face(x, y), mm(z[0]), mm(z[1]), m);
  }
  const [w, h, d] = [mm(x[1] - x[0]), mm(y[1] - y[0]), mm(z[1] - z[0])],
    r = Math.min(mm(round), w / 2.01, h / 2.01, d / 2.01),
    // (from the room it is the plain box)
    shape = withLow(new RoundedBoxGeometry(w, h, d, 1, r), () => new BoxGeometry(w, h, d)),
    o = new Mesh(shape, m);
  o.position.set(mm(x[0] + x[1]) / 2, mm(y[0] + y[1]) / 2, mm(z[0] + z[1]) / 2);
  return place(o);
}

/** The same box on the other side of the middle. */
export const mirrored = ({ x: [x0, x1], ...rest }: Block): Block => ({ x: [-x1, -x0], ...rest });

export type Looks = Record<
  'coat' | 'front' | 'satin' | 'steel' | 'bright' | 'plastic' | 'dark' | 'pcb' | 'header' | 'touch',
  threeTypes.MeshStandardMaterial
>;
/** The looks of the rack and of its devices: the rack's black powder coat, the fronts' black, the chassis' bare steel, bright metal, plastic, a hole's dark, a board, a fan's header, what a hand takes. */
export const looks = (): Looks => ({
  coat: mat(0x1d_1e_22, { metalness: 0.35, roughness: 0.55 }),
  front: mat(0x13_15_18, { metalness: 0.3, roughness: 0.5 }),
  satin: mat(0x4e_53_60, { metalness: 0.6, roughness: 0.42 }),
  steel: mat(0x95_9a_a3, { metalness: 0.7, roughness: 0.42 }),
  bright: mat(0xb9_ba_bf, { metalness: 0.85, roughness: 0.32 }),
  plastic: mat(0x13_15_18, { roughness: 0.6 }),
  dark: mat(0x05_06_08, { roughness: 0.92 }),
  pcb: mat(0x0f_2a_1f, { roughness: 0.6 }),
  header: mat(0xd6_d1_c2, { roughness: 0.6 }),
  touch: mat(TOUCH, { roughness: 0.5 }),
});

/** The PC's part in its lower detail level (`lowOf`): a server shows it from behind, small, and there are many servers. */
export function plainer<T extends threeTypes.Object3D>(part: T): T {
  part.traverse((o) => {
    if (isMesh(o)) {
      o.geometry = lowOf(o.geometry) ?? o.geometry;
    }
  });
  return part;
}

/** Does it draw a picture? The palette merge takes none of these; two that share the material merge by it. */
const printed = (m: threeTypes.Mesh): boolean => Boolean(Reflect.get(m.material, 'map'));

/** A copy with a uv, all zero, and no lower level. */
function zeroUv(g: threeTypes.BufferGeometry): threeTypes.BufferGeometry {
  const out = g.clone(),
    zeros = new Float32Array(2 * g.getAttribute('position').count);
  out.userData = {};
  return out.setAttribute('uv', new BufferAttribute(zeros, 2));
}

/** The geometry with a uv (all zero where it had none), its lower level too: the merge takes only geometries of the same attributes. */
function withUv(g: threeTypes.BufferGeometry): threeTypes.BufferGeometry {
  if (g.hasAttribute('uv')) {
    return g;
  }
  const low = lowOf(g),
    out = zeroUv(g);
  return low ? withLow(out, () => (low.hasAttribute('uv') ? low : zeroUv(low))) : out;
}

const isCopies = (m: threeTypes.Mesh): m is threeTypes.InstancedMesh => m instanceof InstancedMesh;

/** A few copies of one shape cost a draw of their own: they become plain meshes, which merge. */
function spread(set: threeTypes.InstancedMesh): void {
  const at = new Matrix4();
  for (let i = 0; i < set.count; i++) {
    const one = new Mesh(set.geometry, set.material);
    set.getMatrixAt(i, at);
    set.updateMatrix();
    one.applyMatrix4(at.premultiply(set.matrix));
    one.castShadow = set.castShadow;
    one.receiveShadow = set.receiveShadow;
    set.parent?.add(one);
  }
  set.removeFromParent();
}

/** Is one copy of a set under 4 mm across: its shadow is never seen. */
function small({ geometry: g }: threeTypes.Mesh): boolean {
  if (!g.boundingSphere) {
    g.computeBoundingSphere();
  }
  return (g.boundingSphere?.radius ?? 0) < mm(2);
}

/** The most indices a set of copies may have to be spread (`spread`). */
const SPREAD = 9000;

/** The meshes under `o` that no turning or live part holds. */
function stillOf(o: threeTypes.Object3D, out: threeTypes.Mesh[] = []): threeTypes.Mesh[] {
  if (o.userData['spin'] !== true && o.userData['live'] !== true) {
    if (isMesh(o)) {
      out.push(o);
    }
    for (const c of o.children) {
      stillOf(c, out);
    }
  }
  return out;
}

/** A finished part in a few draws: its lights and its prints by their material, all else by its palette. What still moves in it (`userData.spin`, `live`) stays apart. */
export const settled = <T extends threeTypes.Object3D>(part: T): T => whole(settledSteps(part));

/** `settled` in steps. */
export function* settledSteps<T extends threeTypes.Object3D>(part: T): Generator<void, T> {
  for (const m of stillOf(part)) {
    yield;
    m.geometry = withUv(m.geometry);
    const merges = !Array.isArray(m.material) && !m.material.transparent,
      indices = m.geometry.index?.count ?? 0;
    if (!isCopies(m)) {
      continue;
    }
    if (merges && m.count * indices <= SPREAD) {
      spread(m);
    } else if (small(m)) {
      m.castShadow = false;
    }
  }
  yield;
  mergeStatic(part, { ok: (m) => glows(m) || printed(m) });
  yield;
  yield* mergePaletteSteps(part);
  yield;
  sameShapes(part);
  return part;
}

/** An electrolytic capacitor standing on a board, in the server's frame (mm): its sleeve, its bare top. */
export function capacitor(
  o: { x: number; y: number; z: number; r: number; h: number; sides?: number },
  L: Looks,
): threeTypes.Mesh[] {
  const { x, y, z, r, h, sides = SEG.part } = o,
    sleeve = mat(0x16_29_4d, { roughness: 0.5 });
  return [
    post({ x: mm(x), y: -mm(y), z: mm(z), r: mm(r), h: mm(h), sides }, sleeve),
    post({ x: mm(x), y: -mm(y + h), z: mm(z), r: mm(r * 0.86), h: mm(0.3), sides }, L.bright),
  ];
}
