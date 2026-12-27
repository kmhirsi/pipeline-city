// Which motion of the table (`motion/table.ts`) a part plays, by its kind, its socket and what stands round it.
import { deviceSpec, fanHost, fittedRadiator } from '@/features/board/sim/board';
import type * as boardTypes from '@/features/board/sim/board';
import { isPump } from '@/features/board/sim/removal';
import { isTower } from '../../layout/towers';

type Board = boardTypes.Board;

/** The motion of a radiator with the fans on it: down off the top panel, or back off the front one. */
export const assemblyOf = (slot: string): string => (slot === 'rad-front' ? 'assembly-front' : 'assembly');

/** Does a tower cooler stand over the VRM heat sink? */
const towered = (board?: Board): boolean => board?.devices.some((d) => isTower(deviceSpec(d).visual)) === true;

/** A fan's motion: a heatsink's slides out of its housing, one on a radiator's mount along the radiator, one on a case mount comes off its own wall first (the mount's id starts with its side). */
function fanMotionOf(slot: string, board?: Board): string {
  const host = fanHost(slot) ?? '';
  if (host.startsWith('ram-sink')) {
    return 'fan-sink-east';
  }
  if (host.startsWith('vrm-sink')) {
    return towered(board) ? 'fan-sink-under' : 'fan-sink';
  }
  if (host !== '') {
    return 'fan';
  }
  const onRad = board !== undefined && fittedRadiator(board)?.mounts.includes(slot) === true;
  return onRad ? 'fan-rad' : `fan-${slot.replace(/\d+$/u, '')}`;
}

/** The motion of a part in this slot: a SATA drive comes out on its cage's tray (`tray`), an M.2 stick off its socket, a loop's pump head twists free (`pump`). */
export function motionOf(kind: string, slot: string, board?: Board): string {
  if (kind === 'fan') {
    return fanMotionOf(slot, board);
  }
  if (kind === 'storage' && slot.startsWith('sata')) {
    return 'tray';
  }
  if (kind === 'radiator' && slot === 'rad-front') {
    return 'radiator-front';
  }
  if (kind === 'cooler' && board?.devices.some((d) => d.slot === slot && isPump(d)) === true) {
    return 'pump';
  }
  return kind === 'vrm-sink' && towered(board) ? 'vrm-sink-under' : kind;
}
