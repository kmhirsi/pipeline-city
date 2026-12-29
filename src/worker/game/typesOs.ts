// Snapshot shapes of storage, cloud-storage contracts, the OS and its health panel. types.ts re-exports them.

import type { RulesSnap } from '../../features/economy/sim/acceptRules';
import type { DriveFact } from '../../features/economy/sim/contractFit';
import type { FileKind, FsRun, MountState } from '../../features/storage/sim/fs';
import type { StorageCmd } from '../../features/storage/sim/storage';

/** A storage device and its live statistics. */
export interface StorageSnap {
  deviceId: string;
  /** Board slot id (sata0, sata1, m20). */
  slot: string;
  spec: string;
  name: string;
  burnt: boolean;
  capacityBytes: number;
  usedBytes: number;
  bytesRead: number;
  bytesWritten: number;
  /** The drive is working on a command right now. */
  busy: boolean;
  /** Device ticks for a non-sequential access, and per 256-byte block. */
  latencyTicks: number;
  blockTicks: number;
  /** Streaming throughput in bytes per second at the current effective clock. */
  bytesPerSecond: number;
  /** The OS lives on this device. */
  hasOs: boolean;
  /** What the blocks hold, as runs in LBA order (docs/OS.md, filesystem). */
  fs: {
    runs: FsRun[];
    fragmentation: number;
    byKind: Record<FileKind, number>;
    files: { id: number; owner: string; kind: FileKind; lost: boolean }[];
  };
  /** Wear of each 8-block group, percent of its endurance (the worse member of a mirror). */
  wear: number[];
  /** The block the head (or the last command) rests on: the HDD art seeks to it. */
  headLba: number;
  /** The last commands the drive ran, oldest first: the art replays them (what, where, the seek and transfer ticks). */
  cmds: StorageCmd[];
  /** Wear 0..100 (writes against endurance), bad 8-block groups (both members of a mirror), and blocks of files whose data is lost. */
  wearPct: number;
  badGroups: number;
  lostBlocks: number;
  /** Requests the drive queue holds before reads miss, how many are ahead now, and whether this is a mirrored (RAID 1) module. */
  queueDepth: number;
  queued: number;
  mirror: boolean;
  /** The drive's superblock verdict (stays with the drive), the OS's mount phase for it this boot, and the scan or repair progress (0..1). */
  mount: { state: MountState; phase: MountPhase; progress: number };
  /** Formatting this drive: why it cannot be done now (null = it can), and how many datasets a format would lose. */
  format: { why: string | null; datasets: number };
  /** Server only: the drives of a set. The entry is then the set itself, one drive for the OS, with the set's id and the bay of its port. */
  members?: string[];
  /** Server only: what this drive is in its bay. */
  bay?: BaySnap;
  /** PC only, and only for a drive with files of clients on it: what pulling it out would lose. */
  pull?: BaySnap['pull'];
}

/** A drive in a bay of a server. */
export interface BaySnap {
  /** `loose` a drive of its own, `member` one of a set, `spare` it waits to take the place of a dead one. */
  role: 'loose' | 'member' | 'spare';
  /** The set it is in. */
  set?: string;
  /** For its light. `worn`: it still works and dies soon. `rebuilding`: it takes the set's data. `unfit`: it is too small for its set. */
  state: 'ok' | 'worn' | 'rebuilding' | 'unfit' | 'dead';
  /** The part of the set's data that is on it, 0 to 1. */
  built: number;
  /** Pulling it out: why it must stay (null: it can go), and what would be lost (null: nothing). */
  pull: { why: string | null; loses: string | null };
}

/** A drive set of a server's storage controller. Its room, its files and its traffic are in `storage`, under the same id. */
export interface DriveSetSnap {
  id: string;
  kind: 'mirror' | 'parity';
  name: string;
  state: 'ok' | 'degraded' | 'rebuilding' | 'failed';
  /** How far the rebuild is, 0 to 1. */
  rebuilt: number;
  /** The bay whose bus port shows it. */
  port: string;
  bays: string[];
  capacityBytes: number;
  /** How many reads of clients it works on at once (a single drive: 1). */
  readRate: number;
  hasOs: boolean;
}

/** An open contract offer, with where it would go (or why it cannot go anywhere). */
export interface ContractOfferSnap {
  id: number;
  kind: string;
  name: string;
  client: string;
  hot: boolean;
  bytes: number;
  duration: number;
  readEvery: number;
  /** What a drive must do: the room, the lowest storage tier, the drive time of a read and the ticks that a read may take. */
  blocks: number;
  minDriveTier: number;
  readTicks: number;
  readDeadline: number;
  /** Reads that may be missed; the next one ends the contract. */
  maxMisses: number;
  /** Dollars per tick held on a plain drive and on mirrored storage; the fee per missed read; what too many misses cost, and the penalty if the data is lost. */
  rate: number;
  mirrorRate: number;
  fee: number;
  breach: number;
  penalty: number;
  /** Ticks until it goes away. */
  expiresIn: number;
  /** For the machine in view (the page has every machine in `ContractsSnap.drives`): can it hold the data now, why not, and on which drive. */
  canAccept: boolean;
  why: string | null;
  deviceId: string | null;
}

/** The data of a contract on its way to another drive. */
interface ContractMoveSnap {
  machine: number;
  /** The name of the machine and of the drive. */
  on: string;
  drive: string;
  /** 0 to 1, and the ticks that are left at this speed. */
  done: number;
  left: number;
  /** Why no byte moves now, or null. */
  wait: string | null;
}

/** A contract running: the dataset on its drive, its health, the next read and the income. */
export interface ContractSnap {
  id: number;
  kind: string;
  name: string;
  client: string;
  hot: boolean;
  deviceId: string;
  drive: string;
  bytes: number;
  mirrored: boolean;
  duration: number;
  /** Ticks left to hold. */
  left: number;
  /** `ok`: reads can be served now. `unservable`: the OS is down, the drive is not mounted or its queue is full. `lost`: the data is gone. */
  health: 'ok' | 'unservable' | 'lost';
  /** Why no read can be served now; null while it can. `queue`: too many reads wait at the drive. */
  cause: 'off' | 'starting' | 'os' | 'drive' | 'queue' | null;
  /** The machine whose drive holds it; absent means the first one. */
  machine?: number;
  /** Ticks until the next read request, and the reads waiting for the drive. */
  nextRead: number;
  pending: number;
  served: number;
  missed: number;
  maxMisses: number;
  rate: number;
  earned: number;
  fees: number;
  /** What a drive must do, as in the offer, and the ticks between reads. */
  readEvery: number;
  blocks: number;
  minDriveTier: number;
  readTicks: number;
  readDeadline: number;
  /** What one more missed read costs, what too many of them cost, and what lost data costs. */
  fee: number;
  breach: number;
  penalty: number;
  /** The last read: how long it took (null: none yet), how long ago it ended, and whether it was missed. Then the ticks until the first read that waits is missed (null: none waits). */
  lastRead: number | null;
  readAgo: number | null;
  late: boolean;
  readLeft: number | null;
  /** A rule of the player took it. */
  auto: boolean;
  move: ContractMoveSnap | null;
}

export interface ContractsSnap {
  open: boolean;
  offers: ContractOfferSnap[];
  active: ContractSnap[];
  /** The drives of every machine, while the page shows them (`showDrives`). */
  drives?: DriveFact[];
  /** The rules that accept offers for the player. */
  rules: RulesSnap;
}

/** The OS's view of a drive this boot: `unmounted` (no OS up, or the drive is unformatted), then `scanning`, `repairing` and `mounted`. */
export type MountPhase = 'unmounted' | 'scanning' | 'repairing' | 'mounted';

/** One line of the health panel. */
export interface HealthItem {
  level: 'ok' | 'warn' | 'bad';
  text: string;
}

/** One ingested job in the OS queue. */
export interface OsJobSnap {
  /** Kernel table slot (0..7). */
  slot: number;
  keyId: number;
  label: string;
  state: 'queued' | 'running' | 'result';
  /** The job sits in the spool on the drive (always true: every kernel queue row is spooled). */
  persisted: boolean;
  /** 0 = running now or next to run; counts queued jobs ahead of it. Results awaiting delivery use -1. */
  ahead: number;
}

export interface OsSnap {
  spec: string;
  tier: number;
  name: string;
  /** Storage device and slot it is installed on. */
  deviceId: string;
  slot: string;
  /** Programs the kernel may run at once (1 for v1). */
  programSlots: number;
  /** Jobs the queue can hold (OS tier field, bounded by disk space). */
  queueSlots: number;
  /** The kernel is up (booted and powered). */
  up: boolean;
  queue: OsJobSnap[];
  runningKeyId: number | null;
  /** The job spool on the drive (docs/NETWORK.md "Spool"). `used` counts spooled jobs and the slots reserved for downloads. */
  spool: { slotBytes: number; slots: number; used: number; freeBytes: number; full: boolean };
  /** The spool is full (same as `spool.full`, as a chip field). Optional and additive: absent means false. */
  spoolFull?: boolean;
  /** The OS menu: the spool settings and, per drive, whether it may hold spool slots, why not, and how many it holds now (docs/OS.md "OS menu"). Optional and additive. */
  config?: {
    /** Most queue slots wanted (null: as many as the OS allows) and the most this OS allows. */
    spoolWanted: number | null;
    spoolMax: number;
    /** The slots the automatic setting uses (the OS tier's default); `spoolMax` is the most the job table holds. */
    spoolAuto?: number;
    drives: {
      deviceId: string;
      slot: string;
      name: string;
      tier: number;
      home: boolean;
      on: boolean;
      why: string | null;
      slots: number;
      freeBytes: number;
      alloc: number | null;
      maxSlots: number;
      needsFormat: boolean;
      formatWhy: string | null;
      reserveBytes: number | null;
      dataBytes: number;
      capacityBytes: number;
      usedBytes: number;
      osBytes: number;
    }[];
  };
}
