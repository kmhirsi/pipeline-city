// The switch box on the desk beside the monitor's foot, with two PCs: the one monitor shows the PC in focus, whose button is lit.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { mat } from '@/core/render/three/materials';
import { post, SEG, softBox } from '@/core/render/three/geometry';
import { BEHIND_BOX, boxRun, switchBox } from './benchruns';
import { cableMesh } from './wires3d';
import type * as wiresTypes from './wires3d';

const VIDEO: wiresTypes.Look = { r: 58, base: '#1d1f24', accent: '#959aa3' };

/** A button of the switch box: lit for the PC that has the monitor, dark for the other. */
function button(x: number, front: { y: number; z: number }, lit: boolean): threeTypes.Object3D {
  const glow = lit ? { emissive: 0x3d_e4_ff, emissiveIntensity: 0.8 } : {};
  return softBox(
    { x: x - 230, y: front.y - 40, w: 460, h: 60 },
    front.z - 230,
    front.z + 230,
    mat(0x13_15_18, glow),
    25,
  );
}

/** The switch box, its cable down through the desk behind it, and its two buttons, each lit and dark. */
export function switchBox3d(): { root: Group; buttons: threeTypes.Object3D[][] } {
  const { x, y, z, w, h, d } = switchBox(),
    root = new Group(),
    face = { y: -(y + h), z: z + d / 2 };
  const plastic = mat(0x1d_1e_22, { roughness: 0.5 }),
    cap = mat(0x13_15_18, { roughness: 0.6 });
  root.add(
    softBox({ x: x - w / 2, y: face.y, w, h }, z, z + d, plastic, 60),
    post({ x, y: -y, z: z - BEHIND_BOX, r: 190, h: 20, sides: SEG.disc }, cap),
    cableMesh(boxRun(VIDEO.r), VIDEO),
  );
  const buttons = [-420, 420].map((dx) => [button(x + dx, face, true), button(x + dx, face, false)]);
  root.name = 'switch box';
  return { root, buttons };
}
