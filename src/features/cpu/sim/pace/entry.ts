// One line of the timing map (table.ts): what the pipelines showed of a workload.

import { Counter, COUNTER_COUNT } from '../engines/counters';
import { Regions } from './regions';

/** Who else asks for the memory: the running threads of the same core, and the other cores that run. Each is counted up to these. */
const MOST_LIVE = 4;
const MOST_OTHERS = 15;
const PLACES = MOST_LIVE * (MOST_OTHERS + 1);

/** Instructions in one place before its own pace counts. */
const SOME = 400;

/** The counters that a paced engine counts itself. */
const OWN: ReadonlySet<number> = new Set([
  Counter.Cycles,
  Counter.Retired,
  Counter.TlbHits,
  Counter.TlbMisses,
  Counter.PageFaults,
]);

/** What a pipeline showed of a workload: its cycles, its instructions and what its counters (engines/counters.ts) counted meanwhile. */
export interface Seen {
  cycles: number;
  instructions: number;
  counts?: Float64Array;
}

/** Cycles and instructions, by place. */
export class PaceEntry {
  readonly cycles = new Float64Array(PLACES);
  readonly instructions = new Float64Array(PLACES);
  allCycles = 0;
  allInstructions = 0;
  private readonly counts = new Float64Array(COUNTER_COUNT);
  readonly regions = new Regions();
  /** The run that was seen last. */
  run = Number.NaN;

  add(place: number, { cycles, instructions, counts }: Seen): void {
    this.cycles[place] = (this.cycles[place] ?? 0) + cycles;
    this.instructions[place] = (this.instructions[place] ?? 0) + instructions;
    this.allCycles += cycles;
    this.allInstructions += instructions;
    for (let k = 0; k < (counts?.length ?? 0); k++) {
      this.counts[k] = (this.counts[k] ?? 0) + (counts?.[k] ?? 0);
    }
  }

  /** Adds to `counters` what `n` instructions cost here: the misses, the stalls and so on, which a paced engine does not see. `rest` keeps the fractions. */
  credit(n: number, counters: Float64Array, rest: Float64Array): void {
    if (n === 0 || this.allInstructions === 0) {
      return;
    }
    const share = n / this.allInstructions;
    for (let k = 0; k < COUNTER_COUNT; k++) {
      const seen = this.counts[k] ?? 0;
      if (seen > 0 && !OWN.has(k)) {
        const more = seen * share + (rest[k] ?? 0),
          whole = Math.floor(more);
        rest[k] = more - whole;
        counters[k] = (counters[k] ?? 0) + whole;
      }
    }
  }

  /** The mean pace in all places, or null before there is one. */
  get mean(): number | null {
    return this.allInstructions > 0 ? this.allCycles / this.allInstructions : null;
  }

  /** The pace in one place, or null when too little was seen there. */
  at(place: number): number | null {
    const n = this.instructions[place] ?? 0;
    return n >= SOME ? (this.cycles[place] ?? 0) / n : null;
  }
}

/** The place of a thread among `live` running threads of its core while `others` other cores run. */
export const placeOf = (live: number, others: number): number =>
  Math.min(MOST_LIVE, Math.max(1, live)) - 1 + MOST_LIVE * Math.min(MOST_OTHERS, others);
