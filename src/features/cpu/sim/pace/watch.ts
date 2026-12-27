// What one hardware core does, for the timing map: the stretches in which its threads run the same things, with the cycles and the instructions of each.

import type { Core } from '../core';
import type { EngineFetch } from '../engines/fetch';
import { Counter, COUNTER_COUNT } from '../engines/counters';
import { placeOf } from './entry';
import { retiredByThread, spaceOf } from './lane';
import type { PaceTable, Workload } from './table';

/** What the watch asks the machine's pacer. */
interface Around {
  workload: (c: Core) => Workload;
  table: () => PaceTable;
  others: (c: Core) => number;
}

const NOBODY = -3;

export class CoreWatch {
  readonly first: Core;
  /** The address space of each thread in this stretch, or `NOBODY` for one that is parked or has ended. */
  private readonly spaces: number[];
  /** What each thread runs, from the start of the stretch. */
  private runs: (Workload | null)[] = [];
  private others = 0;
  private cycle = 0;
  /** The engine's cycle in the last look, and the cycles of this stretch in which it stood still: the guard's surcharge, a page walk, the coprocessor. */
  private last = 0;
  private stood = 0;
  private readonly retired: number[];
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
    this.spaces = threads.map(() => NOBODY);
    this.retired = threads.map(() => 0);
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
    return this.runs.every((w) => w === null || this.around.table().knows(w));
  }

  /** After a cycle: true when a thread has changed its address space, parked or woke, so that a new stretch starts. */
  look(): boolean {
    const { cycle } = this.engine;
    if (cycle === this.last) {
      this.stood++;
    }
    this.last = cycle;
    for (let t = 0; t < this.threads.length; t++) {
      const c = this.threads[t];
      if (c !== undefined && this.spaces[t] !== (c.intc.parked ? NOBODY : spaceOf(c))) {
        return true;
      }
    }
    return false;
  }

  /** The stretch ends: what it showed goes into the map. */
  flush(): void {
    const cycles = this.engine.cycle - this.cycle + this.stood,
      live = this.runs.filter((w) => w !== null).length,
      now = this.counts();
    if (cycles > 0 && live > 0) {
      const { counters } = this.engine.view,
        all = (counters[Counter.Retired] ?? 0) - (this.counters[Counter.Retired] ?? 0),
        moved = this.counters.map((x, k) => (counters[k] ?? 0) - x);
      for (const [t, w] of this.runs.entries()) {
        if (w !== null) {
          const instructions = ((now[t] ?? 0) - (this.retired[t] ?? 0)) / (this.shared ? live : 1);
          const counts = moved.map((x) => (all > 0 ? (x * instructions) / all : 0));
          this.around.table().learn(w, placeOf(live, this.others), { cycles, instructions, counts });
        }
      }
    }
    this.open();
  }

  private open(): void {
    this.cycle = this.engine.cycle;
    this.last = this.cycle;
    this.stood = 0;
    this.counters.set(this.engine.view.counters.subarray(0, COUNTER_COUNT));
    for (const [t, n] of this.counts().entries()) {
      this.retired[t] = n;
    }
    for (const [t, c] of this.threads.entries()) {
      this.spaces[t] = c.intc.parked ? NOBODY : spaceOf(c);
    }
    this.runs = this.threads.map((c, t) => (this.spaces[t] === NOBODY ? null : this.around.workload(c)));
    this.others = this.around.others(this.first);
  }

  /** Whether the engine has one count of instructions for all its threads: those that run share it. */
  private get shared(): boolean {
    return retiredByThread(this.engine.view) === null;
  }

  /** The instructions so far of each thread, or of the whole core for each. */
  private counts(): number[] {
    const { view } = this.engine,
      own = retiredByThread(view);
    return this.threads.map((_, t) => own?.[t] ?? view.counters[Counter.Retired] ?? 0);
  }
}
