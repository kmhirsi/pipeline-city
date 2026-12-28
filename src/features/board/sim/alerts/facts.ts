// The machine of a snapshot, as the sim's rules read it: its board and its cables. The game's page and Build my PC's stage both have a snapshot. Pure.
import { BLOCK_BYTES } from '@/core/sim/memmap';
import type { Snapshot, StorageSnap } from '@/worker/game/types';
import { isServer } from '../board';
import type * as boardTypes from '../board';
import type { Cables } from '../cableList';

export const boardOf = (s: Pick<Snapshot, 'boardTier' | 'caseTier' | 'devices' | 'board'>): boardTypes.Board => ({
  tier: s.boardTier,
  caseTier: s.caseTier,
  nextId: 0,
  devices: s.devices.map((d) => ({
    id: d.id,
    spec: d.spec,
    slot: d.slot,
    ...(d.requestedClock === null ? {} : { clock: d.requestedClock }),
    ...(d.burnt ? { burnt: true } : {}),
    // (how far a part is worn changes with each tick: `serverRun.ts` says it, and here it only tells a worn-out part from a burnt one)
    ...(d.burnt && d.worn !== undefined ? { worn: 1 } : {}),
  })),
  ...(s.board.burnt ? { burnt: true } : {}),
});

export const cablesNow = (s: Pick<Snapshot, 'cables'>): Cables =>
  Object.fromEntries(s.cables.map((c) => [c.id, c.connected]));

/** Why a machine that starts has no link (`computeLink`): it comes by itself. */
export const STARTS = 'the OS is starting';

/** The tier of the OS that uses the drive it is on and no other: a second drive gives it no room. */
export const ONE_DRIVE_OS = 1;

/** The tier of the largest OS: there is no bigger one to buy. */
const TOP_OS = 4;

/** What gives the jobs that wait more room: a bigger OS, a second drive (the OS has slots that no drive has room for), or else a faster processor. */
export function roomFor({ os }: Pick<Snapshot, 'os'>): 'os' | 'storage' | 'cpu' {
  if (os && os.tier !== ONE_DRIVE_OS && os.queueSlots < (os.config?.spoolWanted ?? os.config?.spoolAuto ?? 0)) {
    return 'storage';
  }
  return os && os.tier >= TOP_OS ? 'cpu' : 'os';
}

/** The share of a drive that its files take. The jobs that wait use the free room and leave again: they do not fill a drive. */
export const filesShare = (d: Pick<StorageSnap, 'usedBytes' | 'capacityBytes' | 'fs'>): number =>
  d.capacityBytes > 0 ? (d.usedBytes - d.fs.byKind.spool * BLOCK_BYTES) / d.capacityBytes : 0;

/** Is this machine a server? */
export const atServer = (s: Pick<Snapshot, 'boardTier'>): boolean => isServer({ tier: s.boardTier });
