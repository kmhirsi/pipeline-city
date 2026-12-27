// The key in the PC's USB port: where it sits, and its model there (the machine shows it, `machine/rigs.ts` `setKey`; the room carries it there
// and back, `carry.ts`).
import { Quaternion, Vector3 } from 'three';
import { ioPort } from '@/features/board/render/layout/boardlayout';
import { USB_PORT } from '@/features/board/render/layout/layout';
import { lanyardColour } from '../../desk/props/props';
import { BOARD_Z } from '../roomplan';
import { keyModel } from './heap';
import type { Group, KeyEnd, KeySnap, P3 } from './types';

/** A plugged key's end of the way: its centre with the plug seated in the port, pulled out west first. */
export const PORT_END: KeyEnd = {
  at: { x: USB_PORT.x - 380, y: -(USB_PORT.y + USB_PORT.h / 2), z: BOARD_Z + ioPort('usb0').z },
  // (just out of the port: the monitor's cable hangs down behind it, 1200 west of the seated key)
  from: { x: -200, y: 0, z: 0 },
};
/** `PORT_END` of a PC that stands `spot` from the desk's place. */
export const portEnd = (spot: P3): KeyEnd => ({
  at: { x: PORT_END.at.x + spot.x, y: PORT_END.at.y + spot.y, z: PORT_END.at.z + spot.z },
  from: PORT_END.from,
  spot,
});
/** It lies on its side, as the port holds it. */
export const PORT_Q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

/** The key as it sits in the port: the heap's own model, its cap in its workload's colour. */
export function portKey(k: Pick<KeySnap, 'type'>): Group {
  const g = keyModel(lanyardColour(k));
  g.position.set(PORT_END.at.x, PORT_END.at.y, PORT_END.at.z);
  g.quaternion.copy(PORT_Q);
  return g;
}
