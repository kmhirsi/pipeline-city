// One thread of a paced engine (paced.ts): where it is, how fast it goes, and what it runs.

import type { Core } from '../core';
import { COUNTER_COUNT } from '../engines/counters';
import type { ViewState } from '../engines/view';
import { PaceEntry } from './entry';
import { LoopWatch } from './loop';
import { regionOf } from './regions';

/** How a thread goes: the cycles an instruction takes, and what the pipelines showed of it. */
export interface Pace {
  readonly cycles: number;
  readonly seen: PaceEntry;
}

/** What a paced engine asks the timing map. */
export interface Pacing {
  /** The pace of thread `c` now, while `live` threads of its hardware core run. */
  paceOf: (c: Core, live: number) => Pace;
}

const FIRST: Pace = { cycles: 1, seen: new PaceEntry() };

/** What thread `c` runs: its page table, or -2 for a program behind the protection unit, or -1 for the kernel. */
export function spaceOf(c: Core): number {
  if (c.mmu.enabled) {
    return c.mmu.table;
  }
  return c.mpu.enabled ? -2 : -1;
}

/** The instructions that each thread has retired, when the engine counts them by thread. */
export function retiredByThread(v: object): Float64Array | null {
  return 'threadRetired' in v && v.threadRetired instanceof Float64Array ? v.threadRetired : null;
}

export class Lane {
  /** Cycles until its next instruction is due: it is due at 0 and below. */
  wait = 0;
  readonly loop: LoopWatch;
  /** Its pace, for the address space and the number of running threads that it was asked for. */
  private pace = FIRST;
  private space = Number.NaN;
  /** The part of the code that it is in, and the cycles of an instruction there. */
  private region = -1;
  private cycles = 1;
  private live = 0;
  /** The part of an instruction that a sleep has left over. */
  private part = 0;
  /** Instructions whose misses and stalls are not counted yet, and the fractions of a count. */
  private due = 0;
  private readonly rest = new Float64Array(COUNTER_COUNT);

  constructor(
    readonly core: Core,
    public pc: number,
    public over: boolean,
  ) {
    this.loop = new LoopWatch(core);
  }

  /** The cycles that its next instruction takes, while `live` threads of the core run. */
  next(pacing: Pacing, live: number, view: ViewState): number {
    const space = spaceOf(this.core);
    if (space !== this.space || live !== this.live) {
      this.settle(view);
      this.space = space;
      this.live = live;
      this.pace = pacing.paceOf(this.core, live);
      this.region = -1;
    }
    const region = regionOf(this.pc);
    if (region !== this.region) {
      this.region = region;
      this.cycles = this.pace.cycles * this.pace.seen.regions.factor(region);
    }
    this.due++;
    return this.cycles;
  }

  /** The next strides of `cycles` cycles, up to `most`, in which it only waits: no interrupt is taken, no timer fires, and it is parked, over or asleep. */
  still(cycles: number, most: number): number {
    const { intc, mpu, timer } = this.core;
    let n = most;
    if (intc.parked) {
      if (intc.wakes) {
        return 0;
      }
    } else if (!this.over) {
      if (mpu.tripped || intc.next() >= 0) {
        return 0;
      }
      n = Math.min(n, Math.ceil(this.loop.rest / cycles));
    }
    return timer.interval === 0 ? n : Math.min(n, Math.ceil((timer.interval - timer.count) / cycles) - 1);
  }

  /** `n` such strides: the instructions that it would do in them. */
  pass(cycles: number, n: number): number {
    const { intc, timer } = this.core;
    if (timer.interval !== 0) {
      timer.count += n * cycles;
    }
    if (intc.parked) {
      intc.parkedCycles += n * cycles;
      return 0;
    }
    let done = 0;
    if (!this.over) {
      this.loop.sleeps(n * cycles);
      for (let k = 0; k < n; k++) {
        done += this.spins(cycles);
      }
    }
    return done;
  }

  /** It sleeps in a loop: the instructions that it would do in these cycles. */
  spins(cycles: number): number {
    const done = cycles / this.cycles + this.part,
      whole = Math.floor(done);
    this.part = done - whole;
    this.due += whole;
    return whole;
  }

  /** The pace is asked for again: the other cores do something else now, or the map knows more. */
  refresh(view: ViewState): void {
    this.settle(view);
    this.space = Number.NaN;
  }

  /** Counts what its instructions since the last time cost. */
  settle(view: ViewState): void {
    this.pace.seen.credit(this.due, view.counters, this.rest);
    this.due = 0;
  }
}
