// The key in the PC's USB port: where it sits, and its model there (the machine shows it, `machine/rigs.ts` `setKey`; the room carries it there
// and back, `carry.ts`).
import { Quaternion, Vector3 } from 'three';
import { IO_X, ioPort } from '@/features/board/render/layout/boardlayout';
import { USB_PORT } from '@/features/board/render/layout/layout';
import { BOARD_Z } from '../roomplan';
import { FACE, TIP } from '../usbkey/dims';
import { lookOf } from '../usbkey/kinds';
import { PortKey } from '../usbkey/live';
import { outOf, turned } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import type { V3 } from '@/core/render/three/rope';
import type { KeyEnd, KeyFacts, P3 } from './types';

type Stand = standTypes.Stand;

/** How far the port's lip stands out of the panel, and the air between it and the seated key's body. */
const LIP = 18,
  AIR = 14;
/** The port's mouth (`USB_PORT.x` is just inside of it). */
const MOUTH = IO_X - LIP;

/** A plugged key's end of the way: its origin with the connector seated in the port up to the body, pulled out west first. */
export const PORT_END: KeyEnd = {
  at: { x: MOUTH - AIR - FACE, y: -(USB_PORT.y + USB_PORT.h / 2), z: BOARD_Z + ioPort('usb0').z },
  // (just out of the port: the monitor's cable hangs down behind it, 1580 west of the seated key)
  from: { x: -(TIP - FACE + 34), y: 0, z: 0 },
};
const listed = ({ x, y, z }: P3): V3 => [x, y, z],
  named = ([x, y, z]: V3): P3 => ({ x, y, z });
/** `PORT_END` of a PC that stands at `spot`. */
export const portEnd = (spot: Readonly<Stand>): KeyEnd => ({
  at: named(outOf(spot, listed(PORT_END.at))),
  from: named(turned(listed(PORT_END.from), spot.turn)),
  spot,
});
/** It lies on its side, as the port holds it. */
const PORT_Q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
/** The same in the port of a PC with this turn. */
export const portQ = (turn = 0): Quaternion =>
  new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn).multiply(PORT_Q);

/** The key as it sits in the port: the heap's own model, with its light and its inside. */
export function portKey(k: KeyFacts): PortKey {
  const key = new PortKey(lookOf(k));
  key.g.position.set(PORT_END.at.x, PORT_END.at.y, PORT_END.at.z);
  key.g.quaternion.copy(PORT_Q);
  return key;
}
