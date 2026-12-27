// The machines the room has a place for, and the one every game starts with.

import type { MachineInfo, MachineKind } from './typesFleet';

/** The PC every game starts with. */
export const FIRST_MACHINE: Readonly<MachineInfo> = { id: 1, kind: 'pc', name: 'PC 1' };

/** The most machines of each kind: two PCs on the desks and two servers in one rack. */
export const MACHINE_PLACES: Readonly<Record<MachineKind, number>> = { pc: 2, server: 2 };

/** The longest name a machine can have. */
export const MACHINE_NAME_MAX = 24;
