// What the rack's models are built with: boxes and faces given in mm, and the merge of a finished part.
import { BoxGeometry, Mesh, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SEG, place, post, rectBox, withLow } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { glows, mergePalette, mergeStatic } from '@/core/render/three/merge';
import { mat } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { lowOf } from '@/core/render/three/palettemesh';
import { mm } from './plan';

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
  pcb: mat(0x17_3d_29, { roughness: 0.6 }),
  header: mat(0xd6_d1_c2, { roughness: 0.6 }),
  touch: mat(0x1f_66_78, { roughness: 0.5 }),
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

/** A finished part in a few draws: its lights by their material, all else by its palette. What the caller still writes to stays apart (`own`). */
export function settled<T extends threeTypes.Object3D>(part: T): T {
  mergeStatic(part, { ok: (m) => glows(m) });
  mergePalette(part);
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
