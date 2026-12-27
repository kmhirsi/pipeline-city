// The part of a snapshot that one processor of a server shows (features/cpu/SOCKETS.md). The simulator numbers the hardware cores of both sockets in one row,
// the first processor's before the second's; a die shows its own. Pure.

import { HOME_SHIFT } from '@/features/memory/sim/socketLink';
import type { CoresSnap } from '../../sim/pipesnap';

export type { CoresSnap } from '../../sim/pipesnap';

/** Processor number `socket` of the machine, with `cores` hardware cores. */
export interface OneSocket {
  socket: number;
  cores: number;
}

/** The hardware cores of one processor, numbered from 0 as its tiles are. The logical cores keep their numbers. The snapshot itself when the machine has no more. */
export function socketCores(cs: CoresSnap, { socket, cores }: OneSocket): CoresSnap {
  if (socket === 0 && cs.tiles.length <= cores) {
    return cs;
  }
  const from = socket * cores,
    to = from + cores;
  return {
    ...cs,
    live: cs.live
      .filter((l) => l.hw >= from && l.hw < to)
      .map(({ core, hw, parked, job, thread }) => ({ core, hw: hw - from, parked, job, thread })),
    tiles: cs.tiles.slice(from, to),
    ...(cs.stats ? { stats: cs.stats.slice(from, to) } : {}),
  };
}

/** The processor whose memory sticks hold `addr`; undefined on a machine with one processor. */
export function homeOf(cs: CoresSnap | undefined, addr: number): number | undefined {
  const homes = cs?.sockets?.homes ?? [];
  return homes[(addr >>> HOME_SHIFT) % homes.length];
}

/** Whether the memory sticks of `addr` are the ones of `socket` (always, on a machine with one processor). */
export const isNear = (cs: CoresSnap | undefined, socket: number, addr: number): boolean =>
  (homeOf(cs, addr) ?? socket) === socket;
