// The world id `seat.<cable>`: the socket a cable's plug goes into, plugged or not. The marks of the alerts stand there (`ui/alerts`), in the game and in
// Build my PC. A socket has no object of its own for each cable (a fan's is one pin header of the hub), so its box is round the plug's seat.
import { Box3, Vector3 } from 'three';
import { pcOf } from '@/app/pcId';
import { boxOut } from '@/core/render/three/standview';
import type { CableRig } from './cablerig3d';
import type { PcSpot } from './machine/spot';

/** Half the box's side, in world units: about a plug. */
const HALF = 100;
const SEAT = 'seat.';

export const boxAt = ([x, y, z]: CableRig['seat']['at']): Box3 =>
  new Box3(new Vector3(x - HALF, y - HALF, z - HALF), new Vector3(x + HALF, y + HALF, z + HALF));

/** The box of `case@<id>` in the world: the case of the PC that is not in focus, or null. */
export const otherCaseBox = (
  id: string,
  other: { id: number; m: { caseBox: Box3; spot: PcSpot } } | null,
): Box3 | null => (other && pcOf(id) === other.id ? boxOut(other.m.spot.at, other.m.caseBox.clone()) : null);

/** The box of `seat.<cable>` in this machine, in the world; null for another id, or for a cable the machine does not have. */
export function seatBox(
  id: string,
  machine: { rig: (kind: string) => CableRig | null; spot: PcSpot } | null | undefined,
): Box3 | null {
  const rig = id.startsWith(SEAT) ? machine?.rig(id.slice(SEAT.length)) : null;
  return rig && machine ? boxOut(machine.spot.at, boxAt(rig.seat.at)) : null;
}
