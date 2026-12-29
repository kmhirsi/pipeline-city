// Game feature: the drives of every machine as places for the data of clients (features/jobs/JOBS.md "Contracts"). `driveFact` is a `Game` method (see game.ts); the rest are plain helpers.

import * as boardSim from '../../board/sim';
import { readRateOf } from '../../storage/sim/driveSet';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type * as contracts from './contracts';
import type { DriveFact } from './contractFit';

const machineOf = (x: { machine?: number }): number => x.machine ?? 1;

/** Why this drive can hold no data at all now, or null. */
function blockOf(g: Game, d: boardSim.InstalledDevice, s: boardSim.StorageSpec): string | null {
  const name = g.driveName(d),
    { os } = g;
  if (d.burnt === true) {
    return `${name} is burnt out`;
  }
  if (!os) {
    return `${g.name} has no OS to store files: Paged OS 2.0 or better`;
  }
  if (!g.osUp()) {
    return g.powered ? `the OS of ${g.name} is not up yet` : `${g.name} is off: the OS must be up`;
  }
  if (os.spec.fsTier < 2) {
    return `${os.spec.name} cannot store files: Paged OS 2.0 or better`;
  }
  if (s.mirror === true && os.spec.fsTier < 4) {
    return `${name} is a RAID module: it needs Multicore OS 4.0`;
  }
  if (g.draining) {
    return `${g.name} takes no new clients`;
  }
  if (!g.driveUp(d.id)) {
    return `${name} is not mounted`;
  }
  return g.driveCanHold(d.id, 'dataset') ? null : `${name} is not formatted clean`;
}

/** The contracts whose data is on this drive, or on its way to it. */
function onDrive({ biz, id }: Game, deviceId: string): contracts.Contract[] {
  const here = (x: { machine?: number; deviceId: string } | undefined): boolean =>
    x?.deviceId === deviceId && machineOf(x) === id;
  return biz.contracts.filter((c) => here(c) || here(c.move));
}

/** What a drive has to offer; null for a part that is no drive. `not`: a contract that does not count, as it would move away. */
export function driveFact(this: Game, d: boardSim.InstalledDevice, not?: number): DriveFact | null {
  const s = boardSim.deviceSpec(d);
  if (s.kind !== 'storage') {
    return null;
  }
  const disk = this.disks.get(d.id),
    all = onDrive(this, d.id).filter((c) => c.id !== not),
    why = blockOf(this, d, s) ?? (disk ? null : `${this.driveName(d)} is not mounted`),
    here = all.filter((c) => c.deviceId === d.id && machineOf(c) === this.id);
  return {
    machine: this.id,
    on: this.name,
    deviceId: d.id,
    name: this.driveName(d),
    tier: s.tier,
    free: disk?.fs.freeBlocks() ?? 0,
    blocks: disk?.blocks ?? 0,
    reserve: this.osCfg.dataReserve[d.id] ?? null,
    data: disk ? this.datasetBlocks(d.id) : 0,
    mirrored: disk?.redundant ?? false,
    why,
    held: all.length,
    work: all.reduce((n, c) => n + c.readTicks, 0),
    deadline: all.length === 0 ? null : Math.min(...all.map((c) => c.readDeadline)),
    slowest: Math.max(0, ...here.map((c) => c.lastRead ?? 0)),
    missed: here.some((c) => c.late === true),
    rate: disk ? readRateOf(disk) : 1,
    depth: disk?.queueDepth ?? 0,
  };
}

/** The drives of every machine that stands in the room or a rack. */
export const allDrives = (biz: Business): DriveFact[] =>
  biz.machines.flatMap((g) => g.osDrives().flatMap((d) => g.driveFact(d) ?? []));
