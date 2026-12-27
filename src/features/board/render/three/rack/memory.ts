// A server's memory (docs/render/rack.md "Inside a server"), in board space: the PC's own sockets and sticks (`ram3d.ts`), moved by the PC's own motion for a stick
// (`buildmotion.ts`: the latches press out, then the stick comes up and is carried away).
import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as geometryTypes from '@/core/render/three/geometry';
import { DIMM_H } from '../../layout/layout';
import { latchOpen, motionFor, motionSeconds, poseAt, solidAt } from '../buildmotion';
import { turnLatches } from '../partlatch';
import { dimmSlot, ramStick } from '../ram3d';
import { settled } from './kit';
import { Solid } from './moving';
import type * as movingTypes from './moving';
import { mm } from './plan';
import { DIMMS, SINK } from './serverplan';

/** The stick a server takes: bare, registered, with its error correction chip. */
const STICK = 'dimm-ecc';
const MOTION = motionFor('ram');

/** The socket `k`'s rect on the board (units), as the PC's layout gives its own. */
export const dimmRect = (k: number): geometryTypes.RectLike => ({
  x: mm(DIMMS[k] ?? 0) - 85,
  y: mm(SINK.y) - DIMM_H / 2,
  w: 170,
  h: DIMM_H,
});

/** The stick `k` in its socket. `board`: what stands still (the socket's body) goes there. */
export function memory(board: Group, k: number): movingTypes.Part {
  const r = dimmRect(k),
    root = new Group(),
    { housing, latches } = dimmSlot(r, false),
    stick = ramStick(STICK, r, { ecc: true, label: 'ECC' }).root,
    levers: threeTypes.Object3D[] = [...latches.children].map((p) => settled(p));
  board.add(housing);
  settled(stick);
  root.name = `server memory ${k}`;
  root.add(stick, latches);
  const solid = new Solid([stick]),
    whole = motionSeconds(MOTION);
  let at = -1;
  return {
    root,
    anchors: [stick, ...levers],
    pose: (u) => {
      if (u === at) {
        return;
      }
      at = u;
      const s = u * whole;
      stick.position.set(...poseAt(MOTION, s).offset);
      turnLatches(levers, latchOpen(MOTION, s, 'out'));
      solid.set(solidAt(MOTION, s));
    },
  };
}
