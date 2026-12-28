// The pace of one machine (features/cpu/MULTICORE.md "A machine out of view runs at a learned pace"): it teaches the timing map what the pipelines do, and it
// changes them for paced engines and back.

import type { Core } from '../core';
import type { Machine } from '@/core/sim/machine';
import { EngineFetch } from '../engines/fetch';
import { ViewState } from '../engines/view';
import { placeOf } from './entry';
import { spaceOf } from './lane';
import type * as laneTypes from './lane';
import { PacedEngine } from './paced';
import type { PaceTable, Workload } from './table';
import { CoreWatch } from './watch';

/** What the pacer asks the game. */
export interface PaceHost {
  readonly machine: Machine;
  /** What the program on core `c` is: called while the core is out of the kernel. */
  workloadOf: (c: Core) => Workload;
  /** The paces for the processor and the memory in the machine. */
  table: () => PaceTable;
}

/** The kernel of the OS or the boot ROM: it has no end, and it is known after some thousands of instructions. */
const KERNEL: Workload = { name: 'kernel', run: 0, enough: 4000 };

/** Cycles that the paced engines do in one go: what passes between two cores, or between a device and a core, may come so much later. */
const STRIDE = 8;

export class Pacer implements laneTypes.Pacing {
  /** The machine runs at a learned pace now. */
  paced = false;
  /** Base ticks that began paced, and all ticks: for the bench and the tests. */
  readonly ticks = { paced: 0, all: 0 };
  /** The pipelines are to empty, so that paced engines can take their places. */
  private stopping = false;
  private tableNow: PaceTable | null = null;
  private watches: CoreWatch[] = [];
  private engines: PacedEngine[] = [];
  /** Cycles of the stride that are still to pass. */
  private ahead = 0;
  /** A paced core came to a program that the map does not know. */
  private lost = false;

  constructor(private readonly host: PaceHost) {}

  /** A tick starts. `want`: nobody looks at the machine. */
  begin(want: boolean): void {
    this.ticks.all++;
    if (this.fresh()) {
      this.start();
    }
    if (this.paced) {
      this.ticks.paced++;
      if (want) {
        for (const e of this.engines) {
          e.refresh();
        }
      } else {
        this.show();
      }
      return;
    }
    this.flush();
    this.halt(want && this.watches.every((w) => w.known()));
  }

  /** The player looks at the machine now: the pipelines go on where the paced engines are, before the next tick. A machine that went off has no engines. */
  show(): void {
    if (this.paced && !this.fresh()) {
      this.toPipelines();
    }
  }

  /** Before each CPU cycle: true when the paced engines have it. */
  takes(): boolean {
    if (!this.paced) {
      return false;
    }
    if (this.ahead > 0) {
      this.ahead--;
      return true;
    }
    if (this.lost) {
      this.toPipelines();
      return false;
    }
    this.go();
    return true;
  }

  /** Strides, one after the other while nothing but the processor has work in this tick: the clock counts their cycles and does not call. */
  private go(): void {
    const { clock } = this.host.machine;
    for (;;) {
      this.stride();
      const left = Math.floor(clock.alone('cpu') / STRIDE);
      if (this.lost || left === 0) {
        this.ahead = STRIDE - 1;
        return;
      }
      const still = this.still(left - 1);
      if (still > 0) {
        this.pass(still);
      }
      clock.skip('cpu', (still + 1) * STRIDE);
    }
  }

  /** The next strides, up to `most`, in which every core waits: they change nothing but counts. */
  private still(most: number): number {
    let n = most;
    for (const e of this.engines) {
      n = Math.min(n, e.still(STRIDE, n));
      if (n <= 0) {
        return 0;
      }
    }
    return n;
  }

  /** `n` such strides at once. */
  private pass(n: number): void {
    const { mem, second } = this.host.machine;
    for (const e of this.engines) {
      e.pass(STRIDE, n);
    }
    mem?.skip(n * STRIDE, 0);
    second?.mem.skip(n * STRIDE, 0);
  }

  /** After each cycle of the pipelines. */
  passed(): void {
    let changed = false;
    for (const w of this.watches) {
      changed = w.look() || changed;
    }
    if (changed) {
      this.flush();
    }
    if (this.stopping && this.empty()) {
      this.toPaced();
    }
  }

  paceOf(c: Core, live: number): laneTypes.Pace {
    const w = this.workload(c),
      table = this.table();
    if (!table.knows(w)) {
      this.lost = true;
    }
    return { cycles: table.pace(w, placeOf(live, this.others(c))), seen: table.entry(w.name) };
  }

  /** What core `c` runs now. */
  workload(c: Core): Workload {
    return spaceOf(c) === -1 ? KERNEL : this.host.workloadOf(c);
  }

  table(): PaceTable {
    this.tableNow ??= this.host.table();
    return this.tableNow;
  }

  /** The hardware cores beside the one of `c` that run something. */
  others(c: Core): number {
    let n = 0;
    for (const w of this.watches) {
      n += !w.has(c) && w.live() > 0 ? 1 : 0;
    }
    return n;
  }

  /** The next `STRIDE` cycles of every core; the first in turn changes, as in `CoreStepper`. */
  private stride(): void {
    const { engines } = this,
      { bus, mem, second } = this.host.machine,
      n = engines.length,
      first = mem ? (mem.now / STRIDE) % n : 0;
    bus.guardOn = true;
    try {
      for (let i = 0; i < n; i++) {
        engines[Math.floor(first + i) % n]?.advance(STRIDE);
      }
    } finally {
      bus.guardOn = false;
    }
    mem?.skip(STRIDE, 0);
    second?.mem.skip(STRIDE, 0);
  }

  /** Whether the machine was switched on, or got another processor, since the last tick. */
  private fresh(): boolean {
    return this.watches.length === 0 || this.watches.some((w) => w.engine !== w.first.engine);
  }

  private start(): void {
    this.paced = false;
    this.halt(false);
    const { machine } = this.host;
    machine.driver = this;
    this.tableNow = null;
    this.watches = [];
    for (const c of machine.cores) {
      const e = c.engine;
      if (e instanceof EngineFetch && (e.threads?.[0] ?? c) === c) {
        this.watches.push(new CoreWatch(this, e, e.threads ?? [c]));
      }
    }
  }

  /** New stretches for all cores: what one of them does is the company of the others. */
  private flush(): void {
    for (const w of this.watches) {
      w.flush();
    }
  }

  private halt(on: boolean): void {
    this.stopping = on;
    this.host.machine.stepper.quiet = on;
  }

  private empty(): boolean {
    return this.watches.length > 0 && this.watches.every((w) => w.empty());
  }

  private toPaced(): void {
    this.engines = [];
    for (const w of this.watches) {
      const { view } = w.engine;
      if (!(view instanceof ViewState)) {
        throw new TypeError('a pipeline without a view');
      }
      w.flush();
      const e = new PacedEngine(w.engine, this, view);
      e.takeOver(this.host.machine, w.threads);
      w.put(e);
      this.engines.push(e);
    }
    this.halt(false);
    this.paced = true;
    this.lost = false;
    this.ahead = 0;
  }

  private toPipelines(): void {
    for (const w of this.watches) {
      const { engine } = w;
      if (engine instanceof PacedEngine && engine.pipeline instanceof EngineFetch) {
        engine.handBack();
        w.put(engine.pipeline);
      }
    }
    this.paced = false;
    this.lost = false;
  }
}
