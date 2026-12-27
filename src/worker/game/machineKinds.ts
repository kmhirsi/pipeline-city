// The machines the room has a place for, the one every game starts with, and what a machine can be called.

import type { MachineInfo, MachineKind, Result } from './types';

/** The PC every game starts with. */
export const FIRST_MACHINE: Readonly<MachineInfo> = { id: 1, kind: 'pc', name: 'PC 1' };

/** The most machines of each kind: two PCs on the desks and two servers in one rack (the servers are not on sale yet). */
export const MACHINE_PLACES: Readonly<Record<MachineKind, number>> = { pc: 2, server: 2 };

/** The longest name a machine can have. */
export const MACHINE_NAME_MAX = 24;

export function nameMachine(machine: { name: string }, name: string): Result {
  const text = name.trim();
  if (text.length === 0 || text.length > MACHINE_NAME_MAX) {
    return { ok: false, reason: `a name has 1 to ${MACHINE_NAME_MAX} characters` };
  }
  machine.name = text;
  return { ok: true };
}
