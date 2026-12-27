// The drive sets of a server as the game keeps them, and the drive that the OS sees in their place (../STORAGE.md "Drive sets"). Pure helpers; the `Game` methods
// are in volumes.ts and driveSets.ts.

import { getSpec } from '@/features/board/sim/catalog';
import type { InstalledDevice } from '@/features/board/sim/board';
import type { StorageSpec } from '@/features/board/sim/specTypes';
import type { Disk } from './disk';
import { SetDisk } from './setDisk';
import type * as setDiskTypes from './setDisk';

/** The most sets that the controller of a server board keeps. */
const MAX_SETS = 4;

export const SET_IDS: readonly string[] = Array.from({ length: MAX_SETS }, (_, k) => `set${k}`);

export interface DriveSet {
  /** `set0` to `set3`: the id that the OS, the contracts and the save know it by, as a drive has its device id. */
  id: string;
  kind: setDiskTypes.SetKind;
  /** The spec of its drives. */
  spec: string;
  /** The bay whose bus port shows the set. It stays the same when a spare takes the place of the drive in it. */
  port: string;
  /** The bay of each member. */
  bays: string[];
  disk: SetDisk;
}

/** The spec of a set's drives. */
export function driveSpec(id: string): StorageSpec {
  const s = getSpec(id);
  if (s?.kind !== 'storage') {
    throw new Error(`"${id}" is no drive`);
  }
  return s;
}

export const setLabel = (set: Pick<DriveSet, 'id' | 'kind'>): string =>
  `${set.kind === 'mirror' ? 'Mirror' : 'Parity'} ${SET_IDS.indexOf(set.id) + 1}`;

/** The set as the OS sees it: one drive, in the bay of its port. A failed set is a dead drive. */
export const volumeOf = (set: DriveSet): InstalledDevice => ({
  id: set.id,
  spec: set.spec,
  slot: set.port,
  ...(set.disk.failed ? { burnt: true } : {}),
});

/** How many reads of clients a drive works on at once: one, or as many as the set's drives take. */
export const readRateOf = (disk: Disk): number => (disk instanceof SetDisk ? disk.readRate : 1);

/** "drive bay 3" for `drive-bay2`. */
export const bayLabel = (bay: string): string => `drive bay ${Number(bay.slice('drive-bay'.length)) + 1}`;
