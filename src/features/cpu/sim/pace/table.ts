// The timing map (features/cpu/MULTICORE.md "A machine out of view runs at a learned pace"): the cycles that an instruction takes, for what runs (the kernel, or a
// job of some kind and size) on a processor with its caches and memory. The pipelines that run fill it, and the paced engines read it. It is plain counts of
// cycles and instructions, so the same runs in the same order always give the same map.

import { PaceEntry } from './entry';
import type * as entryTypes from './entry';

/** What runs. */
export interface Workload {
  name: string;
  /** Which run of it: another number for each job. */
  run: number;
  /** Instructions after which its pace is known, whatever part of a run they are. */
  enough: number;
}

/** Instructions after which a workload is known when one run of it is over. */
const ONE_RUN = 200;
/** An instruction's cycles when nothing is known at all. */
const DEFAULT_PACE = 2;

/** The paces on one processor with its caches and memory. */
export class PaceTable {
  private readonly entries = new Map<string, PaceEntry>();
  /** All workloads together: how much slower an instruction gets with company. */
  private readonly all = new PaceEntry();

  entry(name: string): PaceEntry {
    let e = this.entries.get(name);
    if (e === undefined) {
      e = new PaceEntry();
      this.entries.set(name, e);
    }
    return e;
  }

  learn(w: Workload, place: number, seen: entryTypes.Seen): void {
    const e = this.entry(w.name);
    e.add(place, seen);
    e.run = w.run;
    this.all.add(place, seen);
  }

  /** Whether enough of the workload was seen to run it by its pace: a whole run, or a long part of one. */
  knows(w: Workload): boolean {
    const e = this.entry(w.name);
    return e.allInstructions >= w.enough || (e.run !== w.run && e.allInstructions >= ONE_RUN);
  }

  /** The cycles of an instruction in a place: as seen there, or the workload's mean, more or less by what the place does to all workloads. */
  pace(w: Workload, place: number): number {
    const e = this.entry(w.name),
      { mean } = e;
    if (mean === null) {
      return this.all.mean ?? DEFAULT_PACE;
    }
    const here = this.all.at(place);
    return e.at(place) ?? (here === null ? mean : (mean * here) / (this.all.mean ?? here));
  }
}
