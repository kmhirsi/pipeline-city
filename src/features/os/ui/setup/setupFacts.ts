// The facts of the machine in view that the "Set up" sheet asks for. Pure.
import { getSpec } from '@/features/board/sim/specs';
import * as osSpecs from '@/features/os/sim/specs';
import { BLOCK_BYTES } from '@/core/sim/memmap';
import type { Snapshot, StorageSnap } from '@/worker/game/types';
import type { Work } from './setupTypes';

export const KIB = 1024;

/** The room of one waiting job on a drive. */
export const JOB_BYTES = osSpecs.SPOOL_BLOCKS_PER_JOB * BLOCK_BYTES;

/** The installed OS. */
export const osNow = (s: Pick<Snapshot, 'os'>): osSpecs.OsSpec | undefined =>
  s.os ? osSpecs.getOsSpec(s.os.spec) : undefined;

export function memoryOf({ devices }: Pick<Snapshot, 'devices'>): number {
  let sum = 0;
  for (const d of devices) {
    const spec = d.burnt ? undefined : getSpec(d.spec);
    sum += spec?.kind === 'ram' ? spec.sizeBytes : 0;
  }
  return sum;
}

/** The fitted processor has virtual memory. */
export const hasMmu = (s: Pick<Snapshot, 'devices'>): boolean =>
  s.devices.some((d) => {
    const spec = d.burnt ? undefined : getSpec(d.spec);
    return spec?.kind === 'cpu' && (spec.mmu?.tlb ?? 0) > 0;
  });

export const isServer = (s: Pick<Snapshot, 'slots'>): boolean => s.slots.some((x) => x.id.startsWith('drive-bay'));

export const clientFiles = (d: StorageSnap): number => d.fs.files.filter((f) => f.kind === 'dataset' && !f.lost).length;

/** A drive that the OS can be on: a fitted one, or the new one (nothing is on it). */
export interface Home {
  slot: string;
  name: string;
  tier: number;
  bytes: number;
  /** What the files of clients on it take. */
  files: number;
  bad: string | null;
}

const badWord = (d: StorageSnap): string | null => {
  if (d.burnt) {
    return 'It is dead.';
  }
  return d.mirror ? 'It holds files only: no machine starts from it.' : null;
};

export const homesOf = (s: Pick<Snapshot, 'storage'>): Home[] =>
  s.storage
    .filter((d) => d.bay === undefined || d.bay.role === 'loose' || d.members !== undefined)
    .map((d) => ({
      slot: d.slot,
      name: d.name,
      tier: getSpec(d.spec)?.tier ?? 0,
      bytes: d.capacityBytes,
      files: d.fs.byKind.dataset * BLOCK_BYTES,
      bad: badWord(d),
    }));

const inK = (bytes: number): string => `${Math.ceil(bytes / KIB)}K`;

/** Why the OS cannot be on this drive, or null. */
export function homeWhy(os: osSpecs.OsSpec, d: Home): string | null {
  const need = os.diskBytes + JOB_BYTES;
  if (d.bad !== null || need + d.files <= d.bytes) {
    return d.bad;
  }
  return need > d.bytes
    ? `Too small: it has ${inK(d.bytes)}, and ${os.name} needs ${inK(need)}.`
    : `The files of clients on it leave no room for ${os.name}.`;
}

/** The jobs that a restart meets now. */
export function workOf(s: Pick<Snapshot, 'os' | 'plugged' | 'powered'>): Work {
  if (!s.powered) {
    return { running: [], waiting: 0 };
  }
  if (!s.os) {
    return { running: s.plugged && !s.plugged.done ? [s.plugged.label] : [], waiting: 0 };
  }
  return {
    running: s.os.queue.filter((j) => j.state !== 'queued').map((j) => j.label),
    waiting: s.os.queue.filter((j) => j.state === 'queued').length,
  };
}

/** The room for waiting jobs: how many there are, and the most that this OS wants. */
export const lineOf = ({ os }: Pick<Snapshot, 'os'>): { now: number; most: number } => ({
  now: os?.queueSlots ?? 0,
  most: os?.config?.spoolWanted ?? os?.config?.spoolAuto ?? os?.queueSlots ?? 0,
});

/** What the drives have free for files of contracts. */
export const contractRoom = ({ os }: Pick<Snapshot, 'os'>): number =>
  (osNow({ os })?.fsTier ?? 0) < 2 ? 0 : (os?.config?.drives ?? []).reduce((sum, d) => sum + d.freeBytes, 0);
