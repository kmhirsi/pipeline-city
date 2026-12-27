// What a die with several cores shows, in the snapshot (docs/DIE.md "Core tiles"): every logical core, the pipeline and the counters of every hardware core, and on
// a server with two processors the link between them. pipesnap.ts exports the types.

import type { PipeSnap } from './pipesnap';

/** One logical core of a multicore CPU, for the die's tiles: which hardware core's pipeline it shares, whether it sleeps, and the job thread it runs (OS 3 and 4). */
export interface CoreLive {
  core: number;
  /** The hardware core (engine) this logical core runs on: logical cores of one hardware core share a pipeline. */
  hw: number;
  parked: boolean;
  /** The context running here: the slot word of the job (0 = none: the kernel or an idle core) and the thread number in it. */
  job: number;
  thread: number;
}

/** A hardware core's cumulative counters since the machine started: the main thread turns two readings into rates (render/die/corestats.ts). */
export interface CoreStats {
  cycles: number;
  retired: number;
  /** Cycles lost to every kind of stall (hazards, flushes, cache misses, the shared L2 port, thread switches). */
  stalls: number;
  /** Of them, the cycles waited for the shared L2 port: the cost of the other cores. */
  l2Wait: number;
  /** This core's L1 misses on a line another core's store dropped. */
  coherence: number;
}

/** The link between two processors, since the machine started: `lines` read from the far sticks and `drops` ordered, by the socket that asked. */
interface SocketsSnap {
  /** The sockets that have memory sticks: the 16K blocks of the memory are dealt out to them in turn. */
  homes: readonly number[];
  lines: number[];
  drops: number[];
}

/** What a multicore die shows: every logical core, a pipeline snapshot per hardware core (the selected one has the stored state too), and the core the detailed view follows. */
export interface CoresSnap {
  selected: number;
  live: CoreLive[];
  /** Per hardware core: stage occupants or the out-of-order structures, and the recent cycles. */
  tiles: PipeSnap[];
  /** Per hardware core, like `tiles`: its counters. */
  stats?: CoreStats[];
  /** A server with two processors: the link between them. */
  sockets?: SocketsSnap;
}
