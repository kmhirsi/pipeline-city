// What a drive is built from, and what a save keeps of its media (disk.ts).

/** What a save keeps of the physical media: wear per group (sparse `[group, writes]`), bad groups and the mechanical-fault stream's state. */
export interface DiskMediaState {
  wear: [number, number][];
  bad: number[];
  rng: number;
}

export interface DiskOpts {
  /** Writes one 8-block group takes before it turns bad (each group varies by up to 20% around it). Default: never wears out. */
  enduranceBlocks?: number;
  /** Requests the drive queue holds before it stops serving reads in time. */
  queueDepth?: number;
  /** A seek costs time by LBA distance (a spinning disk) instead of a flat latency. */
  seekByDistance?: boolean | undefined;
  /** Chance per write that the group fails mechanically (a spinning disk). */
  mechBadRate?: number | undefined;
  /** Seeds the per-group endurance spread and the mechanical failures. */
  seed?: number;
  /** A mirrored module: a second set of media that every write goes to (docs/OS.md, RAID mirror). */
  mirror?: boolean | undefined;
}
