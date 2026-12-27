// What the rack's models are built with: boxes and faces given in mm, and the merge of a finished part.
import type * as threeTypes from 'three';
import { rectBox, softBox } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { glows, mergePalette, mergeStatic } from '@/core/render/three/merge';
import { mat } from '@/core/render/three/materials';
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

/** A box, its edges rounded by `round` mm. */
export const block = ({ x, y, z }: Block, m: threeTypes.Material, round = 0): threeTypes.Mesh =>
  round > 0 ? softBox(face(x, y), mm(z[0]), mm(z[1]), m, mm(round)) : rectBox(face(x, y), mm(z[0]), mm(z[1]), m);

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

/** A finished part in a few draws: its lights by their material, all else by its palette. What the caller still writes to stays apart (`own`). */
export function settled<T extends threeTypes.Object3D>(part: T): T {
  mergeStatic(part, { ok: (m) => glows(m) });
  mergePalette(part);
  return part;
}
