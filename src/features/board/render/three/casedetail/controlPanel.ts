// What each kind's controls share (controls.ts).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { rectBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { tag, unseen } from '@/core/render/three/pick';
import type * as fans3dTypes from '../fans3d';
import type { PowerButton } from './powerbutton';

export interface Controls {
  root: threeTypes.Group;
  power: threeTypes.Group;
  leds: {
    on: threeTypes.MeshStandardMaterial;
    err: threeTypes.MeshStandardMaterial;
    disk: threeTypes.MeshStandardMaterial;
  };
  spins: fans3dTypes.Spin[];
  /** The button live: its cap (in `power`) and its lights. */
  button: PowerButton;
}

/**
 * An unseen plate over the power button, rising above the case's top: the button lies flat on top, so a click head on (the board view) finds it
 * here. It stands beside the button's own group (`Controls.power`, the first with the id), so the outline draws round the button alone.
 */
export function hitPlate(x: number, y: number, z: number): threeTypes.Group {
  const clear = mat(0, { transparent: true, opacity: 0, depthWrite: false }),
    plate = rectBox({ x: x - 210, y: y - 260, w: 420, h: 260 }, z - 210, z + 210, clear);
  return tag(new Group().add(unseen(plate)), 'power');
}
