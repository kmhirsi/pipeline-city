// What one hardware core does, for the timing map: the stretches in which its threads run the same things, with the cycles and the instructions of each.

import type { Core } from '../core';
import { Counter, COUNTER_COUNT } from '../engines/counters';
import type { EngineFetch } from '../engines/fetch';
import { placeOf } from './entry';
import type { PaceTable, Workload } from './table';
import { ThreadWatch } from './threadWatch';

/** What the watch asks the machine's pacer. */
interface Around {
  workload: (c: Core) => Workload;
  table: () => PaceTable;
  others: (c: Core) => number;
}

export class CoreWatch {
  readonly first: Core;
  private readonly watches: ThreadWatch[];
  /** The threads that run in this stretch, and the other cores that do. */
  private running = 0;
  private others = 0;
  /** The cycles of the stretch: those in which the engine stood still too (the guard's surcharge, a page walk, the coprocessor), but not a loop that was only counted (core/sim/spin.ts). */
  private cycles = 0;
  /** The engine's counters at the start. */
  private readonly counters = new Float64Array(COUNTER_COUNT);

  constructor(
    private readonly around: Around,
    public engine: EngineFetch,
    readonly threads: readonly Core[],
  ) {
    const [first] = threads;
    if (first === undefined) {
      throw new RangeError('a hardware core has a thread');
    }
    this.first = first;
    this.watches = threads.map((c) => new ThreadWatch(c));
    this.open();
  }

  has(c: Core): boolean {
    return this.threads.includes(c);
  }

  live(): number {
    let n = 0;
    for (const c of this.threads) {
      n += c.intc.parked ? 0 : 1;
    }
    return this.engine.halted ? 0 : n;
  }

  /** Another engine drives the threads from now on. */
  put(e: EngineFetch): void {
    this.engine = e;
    for (const c of this.threads) {
      c.engine = e;
    }
    this.open();
  }

  /** Nothing is in flight in any thread. */
  empty(): boolean {
    const e: EngineFetch & { selectThread?: (t: number) => void; waiting?: boolean } = this.engine;
    return (
      e.waiting !== true &&
      this.first.cpuStall === 0 &&
      this.threads.every((_, t) => {
        e.selectThread?.(t);
        return e.drained;
      })
    );
  }

  /** Whether the map knows all that runs here. */
  known(): boolean {
    return this.watches.every(({ run }) => run === null || this.around.table().knows(run));
  }

  /** After a cycle: true when a thread has changed its address space, parked or woke, so that a new stretch starts. */
  look(): boolean {
    this.cycles++;
    let changed = false;
    for (const w of this.watches) {
      changed = w.look(this.cycles) || changed;
    }
    return changed;
  }

  /** The stretch ends: what it showed goes into the map. */
  flush(): void {
    const { cycles, running } = this;
    if (cycles > 0 && running > 0) {
      const { counters } = this.engine.view,
        all = (counters[Counter.Retired] ?? 0) - (this.counters[Counter.Retired] ?? 0),
        moved = this.counters.map((x, k) => (counters[k] ?? 0) - x),
        place = placeOf(running, this.others);
      for (const w of this.watches) {
        if (w.run !== null) {
          w.leave(cycles);
          const { instructions } = w,
            counts = moved.map((x) => (all > 0 ? (x * instructions) / all : 0));
          this.around.table().learn(w.run, place, { cycles, instructions, counts });
        }
      }
    }
    this.open();
  }

  private open(): void {
    this.cycles = 0;
    this.counters.set(this.engine.view.counters.subarray(0, COUNTER_COUNT));
    this.running = 0;
    for (const w of this.watches) {
      w.open((c) => this.around.workload(c));
      this.running += w.run === null ? 0 : 1;
    }
    this.others = this.around.others(this.first);
    for (const w of this.watches) {
      w.place(this.around.table(), placeOf(this.running, this.others));
    }
  }
}
