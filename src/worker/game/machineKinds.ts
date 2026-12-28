// The one machine that every game starts with, and what a machine can be called.

import type { PlaceId } from './site/places';
import type { MachineInfo, Result } from './types';

/** The PC every game starts with. */
export const FIRST_MACHINE: Readonly<MachineInfo> = { id: 1, kind: 'pc', name: 'PC 1' };

/** Where a PC stands when the save does not say it: machine 1, and the other one. */
export const FIRST_PLACE: PlaceId = 'desk';
export const SECOND_PLACE: PlaceId = 'bench';

/** The longest name a machine can have. */
export const MACHINE_NAME_MAX = 24;

/** The first free name of a new machine: "PC 2", "Server 3". One that was sold gives its number back. */
export function freeName(machines: readonly { name: string }[], word: 'PC' | 'Server'): string {
  let n = 1;
  while (machines.some((g) => g.name === `${word} ${n}`)) {
    n++;
  }
  return `${word} ${n}`;
}

export function nameMachine(machine: { name: string }, name: string): Result {
  const text = name.trim();
  if (text.length === 0 || text.length > MACHINE_NAME_MAX) {
    return { ok: false, reason: `a name has 1 to ${MACHINE_NAME_MAX} characters` };
  }
  machine.name = text;
  return { ok: true };
}
