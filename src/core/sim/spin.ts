// The idle loop of a machine, run a few times and then counted (features/cpu/MULTICORE.md "What a machine costs"). An OS with nothing to do polls: the same
// few instructions, some 1300 cycles a tick, on one core, while everything else rests. The machine watches two rounds of the loop. If they are the same cycle for
// cycle, and nothing but counts has moved, the rounds that are left in the tick would be the same too: they are added to the counts and not run.
//
// The result is the one of the full run. Only the timeline and the event log miss the rounds, so the game asks for this only on a machine that is not in view.

import type { Machine } from './machine';

/** An engine in a round of the loop: what `Spinner.since` compares and `Spinner.repeat` adds. */
export interface SpinMark {
  readonly cycle: number;
  readonly counters: Float64Array;
  readonly predictor: readonly number[];
}

/** What an engine offers so that its idle loop can be counted. */
export interface Spinner {
  /** A number made of all that decides what the engine does next: its registers, its threads' interrupt state and what is in the pipeline. Counts and ids are not in it. */
  spinKey: () => number;
  spinMark: () => SpinMark;
  /** Whether nothing that `spinKey` cannot see has changed since the mark: the predictor says the same, and no request went to the memory sticks. */
  spinHeld: (m: SpinMark) => boolean;
  /** Count `times` more rounds like the one since the mark. Returns the shared cache's lookups in them. */
  spinRepeat: (m: SpinMark, times: number) => number;
}

/** The machine as the loop sees it. */
type Host = Pick<Machine, 'bus' | 'cores' | 'mem' | 'second' | 'clock'>;

/** The longest loop that is looked for, and the cycles that are watched for it: two rounds of the longest. */
const LONGEST = 240;
const SHORTEST = 8;
const WATCHED = 2 * LONGEST;

/** The round of a loop: the engine at its start, the parked cycles of every core and the writes to devices up to then. */
interface Round {
  spinner: Spinner;
  mark: SpinMark;
  parked: readonly number[];
  writes: number;
}

export class IdleSpin {
  /** Set by the game while the OS of the machine idles and nobody looks at it. */
  on = false;
  /** Cycles that were counted and not run, since power-on. */
  skipped = 0;
  private readonly keys = new Int32Array(WATCHED + 1);
  private n = 0;
  /** The length of the loop, from the last time it was found; 0: not known. */
  private period = 0;
  private round: Round | null = null;
  /** Cycles that are done already: they were counted. */
  private done = 0;
  /** Nothing more to find in this tick. */
  private over = false;

  constructor(private readonly m: Host) {}

  /** A tick starts: anything may have changed since the last one. */
  begin(): void {
    this.n = 0;
    this.round = null;
    this.done = 0;
    this.over = false;
  }

  /** Before a CPU cycle: whether it has to be run. */
  runs(): boolean {
    if (this.done > 0) {
      this.done--;
      return false;
    }
    if (!this.on || this.over) {
      return true;
    }
    this.watch();
    return this.done === 0 || this.done-- === 0;
  }

  private watch(): void {
    const spinner = this.spinnerNow();
    if (!spinner || this.n > WATCHED) {
      this.over = true;
      return;
    }
    const { n, keys } = this;
    keys[n] = spinner.spinKey();
    this.n = n + 1;
    if (this.period === 0) {
      if (n === WATCHED) {
        this.period = this.findPeriod();
        this.over = true; // the next tick uses it
      }
      return;
    }
    if (n === this.period) {
      this.round = this.roundOf(spinner);
    }
    if (n >= this.period && keys[n] !== keys[n - this.period]) {
      this.period = 0; // another loop, or no loop
      return;
    }
    if (n === 2 * this.period) {
      this.count();
      this.over = true;
    }
  }

  /** The engine of the one core that runs, or null when the rounds cannot be counted: another core or a timer runs, or memory is guarded. */
  private spinnerNow(): Spinner | null {
    const { cores, bus } = this.m;
    let running: Machine['cores'][number] | null = null;
    for (const c of cores) {
      if (c.timer.interval !== 0 || c.cpuStall !== 0) {
        return null;
      }
      if (!c.intc.parked) {
        if (running) {
          return null;
        }
        running = c;
      }
    }
    return bus.guard ? null : (running?.engine?.spinner ?? null);
  }

  private roundOf(spinner: Spinner): Round {
    return { spinner, mark: spinner.spinMark(), parked: this.parkedCycles(), writes: this.m.bus.deviceWrites };
  }

  private parkedCycles(): number[] {
    return this.m.cores.map((c) => c.intc.parkedCycles);
  }

  /** The shortest loop that the last cycles are two rounds of, or 0. */
  private findPeriod(): number {
    const { keys } = this;
    for (let p = SHORTEST; p <= LONGEST; p++) {
      let k = WATCHED;
      while (k > WATCHED - p && keys[k] === keys[k - p]) {
        k--;
      }
      if (k === WATCHED - p) {
        return p;
      }
    }
    return 0;
  }

  /** Two rounds were the same: count as many more as fit in the tick, if they moved nothing but counts. */
  private count(): void {
    const { round, period, m } = this;
    const times = Math.floor((m.clock.alone('cpu') + 1) / period);
    if (!round || times < 1 || m.bus.deviceWrites !== round.writes || !round.spinner.spinHeld(round.mark)) {
      return;
    }
    const cycles = times * period;
    const lookups = round.spinner.spinRepeat(round.mark, times);
    this.skipMemory(cycles, lookups);
    for (const [k, c] of m.cores.entries()) {
      c.intc.parkedCycles += times * (c.intc.parkedCycles - (round.parked[k] ?? 0));
    }
    this.done = cycles;
    this.skipped += cycles;
  }

  /** The memory of both processors goes on by as many cycles. The lookups were in the shared cache of the one whose core ran. */
  private skipMemory(cycles: number, lookups: number): void {
    const { mem, second, cores } = this.m;
    const far = second !== null && cores.slice(second.from).some((c) => !c.intc.parked);
    mem?.skip(cycles, far ? 0 : lookups);
    second?.mem.skip(cycles, far ? lookups : 0);
  }
}
