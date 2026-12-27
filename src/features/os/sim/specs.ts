import { jobTableFor, MAX_LCORES, placesFor } from './kernel';
// The OS ladder, as data. An OS is a purchasable item that is INSTALLED onto a storage device (not into a board slot):
// it occupies capacity there and needs a minimum amount of RAM. Only 'single-task resident' (os1) is implemented; the
// later tiers are listed so the shop can show them locked, and so the kernel's seam (`programSlots`, always 1 for v1)
// is a data field rather than a constant. All numbers are placeholders.

export interface OsSpec {
  /** Item id, also what a save stores (`os1`...). */
  id: string;
  tier: number;
  name: string;
  /** What it does better than the OS before it, in one line with a measured number (OS.md "What an OS earns"; `worth.test.ts` holds the order). */
  gain: string;
  /** What it is, for the shop and tooltips. */
  description: string;
  price: number;
  /** Installed RAM needed (bytes). */
  minRamBytes: number;
  /** Capacity the install occupies on the storage device (bytes): the boot image plus system files. */
  diskBytes: number;
  /** Programs the kernel may run at once. The v1 kernel respects this field; it is always 1 there. */
  programSlots: number;
  /** Jobs the ingest queue can hold (further bounded by free disk space, see `queueSlotsFor`). */
  queueSlots: number;
  /** Filesystem tier (docs/OS.md): 1 fixed boot and spool only, 2 allocation and datasets, 3 journal, 4 checksums and mirrored volumes. */
  fsTier: number;
  /** Needs a CPU with an MMU (docs/VM.md): every program gets its own address space. */
  needsMmu?: boolean;
  /** Not implemented yet: shown locked, cannot be bought or installed. */
  later?: boolean;
  visual: string;
}

export const OS_SPECS: readonly OsSpec[] = [
  {
    id: 'os1',
    tier: 1,
    name: 'Resident OS 1.0',
    price: 150,
    minRamBytes: 32 * 1024,
    diskBytes: 12 * 1024,
    programSlots: 1,
    queueSlots: 4,
    fsTier: 1,
    visual: 'os-resident',
    gain: 'The machine stays on and takes the next job by itself: no restart for each key.',
    description:
      'Single-task resident: boots once and stays running. Ingests client keys into a job queue and runs one program at a time.',
  },
  {
    id: 'os2',
    tier: 2,
    name: 'Paged OS 2.0',
    price: 8000,
    minRamBytes: 64 * 1024,
    diskBytes: 24 * 1024,
    programSlots: 1,
    queueSlots: 8,
    fsTier: 2,
    needsMmu: true,
    visual: 'os-coop',
    gain: 'Earns about 10% more than OS 1 on one core and 60% more on two: the drive loads jobs by itself, and each core runs its own job.',
    description:
      'Virtual memory: every program runs in its own address space, claims memory as it touches it and cannot reach the OS. Needs a CPU with an MMU. Runs one program on each core, two at most: a second core runs a second program.',
  },
  {
    id: 'os3',
    tier: 3,
    name: 'Preemptive OS 3.0',
    price: 18_000,
    minRamBytes: 256 * 1024,
    diskBytes: 48 * 1024,
    programSlots: 4,
    queueSlots: 12,
    fsTier: 3,
    needsMmu: true,
    visual: 'os-preempt',
    gain: 'For two logical cores or more: earns about 30% more than OS 2 there, and up to 75% more on the server and HPC processors, as short jobs no longer wait behind long ones. On one core it earns a little less.',
    description:
      'Preemptive scheduling: a timer interrupt shares each core between programs, up to four on one core, up to eight on a multicore CPU and up to 32 on a server, each in its own address space. Needs a CPU with an MMU and 256K of RAM.',
  },
  {
    id: 'os4',
    tier: 4,
    name: 'Multicore OS 4.0',
    price: 25_000,
    minRamBytes: 256 * 1024,
    diskBytes: 96 * 1024,
    programSlots: 8,
    queueSlots: 16,
    fsTier: 4,
    needsMmu: true,
    visual: 'os-smp',
    gain: 'Earns about 5 to 10% more than OS 3 on the server and HPC processors: one threaded job uses several cores at once.',
    description:
      'Preemptive scheduling on every logical core, and threaded programs: one program on several cores at once, with the threads kept on the cores they ran on. On a server it runs up to 32 programs on both processors. Needs a CPU with an MMU and 256K of RAM.',
  },
];

export function getOsSpec(id: string): OsSpec | undefined {
  return OS_SPECS.find((o) => o.id === id);
}

/** The OS tier boots its server kernel (kernel/places.ts) on a machine with server processors. OS 1 and OS 2 have none, they leave the other cores asleep. */
export const isWide = (tier: number, server: boolean): boolean => tier >= 3 && server;

/**
 * How many programs `os` runs at once on a CPU with `cores` hardware cores and `logical` logical ones (docs/MULTICORE.md section 6): the resident OS one (core 0 only),
 * the paged OS one per hardware core up to two, the preemptive and the multicore OS up to two per logical core (at most as many as their kernel has contexts, and never fewer than their own slots).
 */
export function programSlotsOn(os: OsSpec, cores: number, logical: number): number {
  if (os.tier >= 3) {
    const { contexts } = placesFor(true, logical > MAX_LCORES); // (a server with eight logical cores runs no more programs than a PC)
    return Math.max(os.programSlots, Math.min(contexts, 2 * logical));
  }
  return os.tier === 2 ? Math.min(2, cores) : os.programSlots;
}

/** The OS tier boots its multicore kernel on this CPU: the paged OS with a second core, the preemptive and the multicore OS with several logical cores. */
export const smpOn = (tier: number, cores: number, logical: number): boolean =>
  tier === 2 ? cores > 1 : tier >= 3 && logical > 1;

/** One job spread over several cores needs the multicore OS (its threaded programs) and a CPU with at least two logical cores. */
export const threadsOn = (os: OsSpec, logical: number): boolean => os.tier >= 4 && logical > 1;

/** Blocks reserved for each queued job's program on disk (4 KiB; generated programs are far smaller). */
export const SPOOL_BLOCKS_PER_JOB = 16;
/** The most slots any kernel's job table has (the boot header's spool map holds that many). */
export { JT_SLOTS as MAX_QUEUE_SLOTS } from './kernel';
/** The slots the job table of OS `os` has (16, or more with a frame map: 64 bytes of RAM each): no queue is longer. */
export const tableSlots = (os: OsSpec): number => jobTableFor(os.tier).slots;

/** The jobs the PC holds unless the OS menu asks for another number: the tier's, and on a server that runs many `programs` enough for all of them and a few that wait. */
export const autoQueueSlots = (os: OsSpec, programs: number): number =>
  programs > MAX_LCORES ? Math.max(os.queueSlots, programs + 8) : os.queueSlots;

/** The queue bound on the OS drive: what its free space holds, up to the job table. */
export function queueSlotsFor(os: OsSpec, freeBytesAfterInstall: number, blockBytes: number): number {
  const byDisk = Math.floor(freeBytesAfterInstall / (SPOOL_BLOCKS_PER_JOB * blockBytes));
  return Math.max(0, Math.min(byDisk, tableSlots(os)));
}
