// Which drive can hold the data of a client, and which one is best (features/jobs/JOBS.md "Contracts"). Pure: the sim and the page ask the same questions of the same facts.

import type { ContractTerms } from './contracts';

/** What a drive of any machine has to offer. */
export interface DriveFact {
  machine: number;
  /** The name of the machine and of the drive. */
  on: string;
  deviceId: string;
  name: string;
  tier: number;
  /** Blocks: free now, and in all. */
  free: number;
  blocks: number;
  /** What the OS menu reserves for data on it (null: nothing is set), and what data takes of that. */
  reserve: number | null;
  data: number;
  mirrored: boolean;
  /** Why it can hold no data at all now. */
  why: string | null;
  /** The contracts on it (and on their way to it): how many, the drive time of one read of each together, their shortest deadline, and the longest that a last read took (ticks). */
  held: number;
  work: number;
  deadline: number | null;
  slowest: number;
  /** The last read of one of them came too late. */
  missed: boolean;
  /** Reads that it works on at once, and requests that its queue takes. */
  rate: number;
  depth: number;
}

type Wants = Pick<ContractTerms, 'blocks' | 'minDriveTier' | 'readTicks' | 'readDeadline'>;

/** The part of a drive that a rule leaves free for the jobs. */
export const KEEP_FREE = 0.25;

/** Why this drive cannot hold the data, or null. */
export function whyNot(f: DriveFact, t: Wants): string | null {
  if (f.why !== null) {
    return f.why;
  }
  if (f.tier < t.minDriveTier) {
    return `it needs a SATA SSD or better, ${f.name} is too slow`;
  }
  if (f.reserve !== null && f.data + t.blocks > f.reserve) {
    return `${f.name} reserves ${f.reserve} blocks for datasets and ${f.data} are in use: raise the reserve in the OS window`;
  }
  return f.free < t.blocks ? `${f.name} has ${f.free} free blocks, the dataset needs ${t.blocks}` : null;
}

/** The longest that a read can take on it: every client of the drive asks at once. */
export const worstRead = (f: DriveFact, t: Wants): number =>
  Math.max(t.readTicks, Math.ceil((f.work + t.readTicks) / Math.max(0.1, f.rate)), f.slowest);

/** Would reads come too late when every client of the drive asks at once, or did the last one? */
export const isBusy = (f: DriveFact, t: Wants): boolean =>
  f.missed || f.held + 1 > f.depth || worstRead(f, t) > Math.min(t.readDeadline, f.deadline ?? Infinity);

/** The drives that can hold the data, the best first: reads in time, then the slowest one that is good enough (the fast ones stay free), then the most room. */
export const drivesFor = (facts: readonly DriveFact[], t: Wants): DriveFact[] =>
  facts
    .filter((f) => whyNot(f, t) === null)
    .toSorted((a, b) => Number(isBusy(a, t)) - Number(isBusy(b, t)) || a.tier - b.tier || b.free - a.free);

/** The reason that the player can do the most about, of the drives that cannot hold the data. */
export function closestWhy(facts: readonly DriveFact[], t: Wants): string {
  const whys = facts.map((f) => whyNot(f, t)).filter((w) => w !== null);
  return (
    whys.find((w) => /not formatted/u.test(w)) ??
    whys.find((w) => /free blocks|SSD/u.test(w)) ??
    whys[0] ??
    'install a storage drive first'
  );
}

/** Reads that may still be missed before the contract ends: 0 means the next miss ends it. */
export const missesLeft = (c: { missed: number; maxMisses: number }): number => Math.max(0, c.maxMisses - c.missed);
