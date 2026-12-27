// What a hand and the eye take hold of on a rack (docs/render/interact.md "The racks"): an unseen box round each device and each post answers the pointer for
// the many small shapes in it, which no ray meets. The ids: the rack's own, and `<rack>.u<unit>` for a device by its lowest unit.
import { Box3 } from 'three';
import type * as threeTypes from 'three';
import { mat } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { seeThrough, unseen } from '@/core/render/three/pick';
import { block } from './kit';
import type * as kitTypes from './kit';
import { MM } from '../pcbkit3d';
import { RACK, rackHeight } from './plan';
import type * as planTypes from './plan';

const clear = (): threeTypes.Material => mat(0x00_00_00, { transparent: true, opacity: 0, depthWrite: false });

const inMm = (a: number, b: number) => [a / MM, b / MM] as const;

/** An unseen box (mm) that answers the pointer. */
export function holdBox(box: kitTypes.Block): threeTypes.Object3D {
  const hold = unseen(block(box, clear()));
  hold.name = 'hold';
  return hold;
}

/** No ray meets the meshes under `root` any more. */
export function raysPass(root: threeTypes.Object3D): void {
  root.traverse((o) => {
    if (isMesh(o)) {
      seeThrough(o);
    }
  });
}

/** The box that answers for the device `root` (built at its own origin), put round and in `into`, the part of it that moves (a server without its slides). */
export function holdDevice(root: threeTypes.Object3D, into: threeTypes.Object3D): threeTypes.Object3D {
  root.updateMatrixWorld(true);
  const { min, max } = new Box3().setFromObject(into),
    box = { x: inMm(min.x, max.x), y: inMm(min.y, max.y), z: inMm(min.z, max.z) };
  raysPass(root);
  const hold = holdBox(box);
  into.add(hold);
  return hold;
}

/** The four posts' boxes, for the frame `frame`. */
export function holdFrame(
  frame: threeTypes.Object3D,
  { units, rail }: Pick<planTypes.RackPlan, 'units' | 'rail'>,
): void {
  raysPass(frame);
  const half = RACK.w / 2,
    y = [0, rackHeight(units)] as const;
  for (const x of [[-half, -half + RACK.flange] as const, [half - RACK.flange, half] as const]) {
    for (const z of [[0, RACK.web] as const, [rail - RACK.web, rail] as const]) {
      frame.add(holdBox({ x, y, z }));
    }
  }
}
