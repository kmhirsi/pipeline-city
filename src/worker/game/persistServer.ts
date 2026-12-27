// The part of a save that only a server has: its drive sets, its hot spares and the clock of its wear (SAVE.md "Parts of a server"). Plain helpers, not `Game` methods.
// The files of a set are in `disks` under the set's id, as those of a drive are under the drive's.

import type { WearClock } from '../../features/board/sim/serverWear';
import { driveSpec } from '../../features/storage/sim/driveSet';
import { SetDisk } from '../../features/storage/sim/setDisk';
import type * as setDiskTypes from '../../features/storage/sim/setDisk';
import type { Game } from './game';

interface SavedSet {
  id: string;
  kind: setDiskTypes.SetKind;
  /** The spec of its drives. */
  spec: string;
  /** The bay whose bus port shows the set. */
  port: string;
  bays: string[];
  /** How many blocks of each member hold the set's data, in the order of `bays`. */
  built: number[];
  /** More drives went than it can lose. */
  failed?: boolean;
}

export interface SavedServer {
  sets?: SavedSet[];
  /** The bays whose drive waits as a hot spare. */
  spares?: string[];
  wear?: WearClock;
}

/** Nothing for a PC, and for a server that never ran and has no set. */
export function savedServer(g: Game): { server?: SavedServer } {
  const server: SavedServer = {
    ...(g.driveSets.length > 0
      ? {
          sets: g.driveSets.map(({ id, kind, spec, port, bays, disk }) => ({
            id,
            kind,
            spec,
            port,
            bays: [...bays],
            built: disk.members.map((m) => m.built),
            ...(disk.failed ? { failed: true } : {}),
          })),
        }
      : {}),
    ...(g.spareBays.length > 0 ? { spares: [...g.spareBays] } : {}),
    ...(g.wear ? { wear: { ...g.wear } } : {}),
  };
  return Object.keys(server).length > 0 ? { server } : {};
}

/** Makes the sets again, empty: call it before the OS and the drives come back (`restoreOs`). */
export function restoreServer(g: Game, s: SavedServer | undefined): void {
  g.wear = s?.wear ? { ...s.wear } : null;
  g.spareBays = [...(s?.spares ?? [])];
  g.driveSets = (s?.sets ?? []).map(({ id, kind, spec, port, bays, built, failed }) => {
    const disk = new SetDisk(kind, bays.length, driveSpec(spec));
    for (const [k, bay] of bays.entries()) {
      const dev = g.board.devices.find((d) => d.slot === bay && d.burnt !== true);
      disk.place(k, dev ? g.diskFor(dev) : null, built[k] ?? 0);
    }
    disk.failed = failed === true;
    g.disks.set(id, disk);
    return { id, kind, spec, port, bays: [...bays], disk };
  });
}
