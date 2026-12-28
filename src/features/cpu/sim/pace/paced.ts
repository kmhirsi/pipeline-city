// The engine of a machine that is not in view (features/cpu/MULTICORE.md "A machine out of view runs at a learned pace"). It does one whole instruction of a
// thread at a time, with the semantics that all engines share (`EngineBase`), and then the thread waits the cycles that the timing map gives for one. There is
// no pipeline and no cache: nothing is in flight between two cycles, so an interrupt is taken at once and a pipeline can take over at any cycle.

import { KERNEL_FAULT } from '@/core/sim/memmap';
import type { Core } from '../core';
import { EngineBase } from '../engines/base';
import type { EngineState } from '../engines/contract';
import type { ThreadPlace } from '../engines/fetch';
import { F, F_MEM, OPF, OP_ECALL } from '../engines/ops';
import { Counter } from '../engines/counters';
import type { ViewState } from '../engines/view';
import { Lane, retiredByThread } from './lane';
import type * as laneTypes from './lane';

/** The pipeline that the engine stands in for: it goes on where this one stops. */
export interface Pipeline {
  readonly cycle: number;
  readonly memSystem: EngineBase['memSystem'];
  storedState: () => EngineState;
  places: () => ThreadPlace[];
  resume: (places: readonly ThreadPlace[], cycle: number) => void;
}

export class PacedEngine extends EngineBase {
  private readonly lanes: Lane[] = [];
  private readonly retired: Float64Array | null;
  /** The threads that run in this turn. */
  private running = 0;

  constructor(
    readonly pipeline: Pipeline,
    private readonly pacing: laneTypes.Pacing,
    view: ViewState,
  ) {
    super({}, 1, view);
    this.retired = retiredByThread(view);
  }

  /** Take the threads `cores` of a machine over from the pipeline, which has nothing in flight. */
  takeOver(machine: EngineBase['machine'], cores: readonly Core[]): void {
    this.machine = machine;
    this.bus = machine.bus;
    this.ramSize = machine.ram.length;
    this.cores = [...cores];
    this.cycleNo = this.pipeline.cycle;
    const places = this.pipeline.places();
    for (const [t, core] of cores.entries()) {
      const { pc, over } = places[t] ?? { pc: 0, over: true };
      this.lanes.push(new Lane(core, pc, over));
    }
    this.isHalted = this.lanes.every((l) => l.over);
    this.useThread(0);
  }

  /** The pipeline goes on where this engine is. */
  handBack(): void {
    for (const l of this.lanes) {
      l.settle(this.v);
    }
    this.pipeline.resume(this.places(), this.cycleNo);
  }

  /** A tick starts. */
  refresh(): void {
    for (const l of this.lanes) {
      l.refresh(this.v);
    }
  }

  override places(): ThreadPlace[] {
    return this.lanes.map(({ pc, over }) => ({ pc, over }));
  }

  readonly drained = true;
  override get pc(): number {
    return this.lanes[0]?.pc ?? 0;
  }
  override get memSystem(): EngineBase['memSystem'] {
    return this.pipeline.memSystem;
  }
  override storedState(): EngineState {
    return this.pipeline.storedState();
  }

  step(): void {
    this.advance(1);
  }

  /** The next `cycles` cycles: the timers count, parked threads wake, interrupts are taken, and each thread does the instructions that are due. */
  advance(cycles: number): void {
    if (this.isHalted) {
      this.running = 0;
      return;
    }
    this.running = this.wake(cycles);
    if (this.running === 0) {
      return;
    }
    this.cycleNo += cycles;
    this.bump(Counter.Cycles, cycles);
    for (let t = 0; t < this.lanes.length; t++) {
      const l = this.lanes[t];
      if (l !== undefined && !l.over && !l.core.intc.parked) {
        this.did(t, this.turn(l, t, cycles));
      }
    }
    this.bus.stallCycles = 0; // the learned pace has the guard's surcharge in it
  }

  /** Thread `t` has done `n` instructions. */
  private did(t: number, n: number): void {
    this.bump(Counter.Retired, n);
    if (this.retired !== null) {
      this.retired[t] = (this.retired[t] ?? 0) + n;
    }
  }

  /** The next strides of `cycles` cycles, up to `most`, in which all its threads only wait. */
  still(cycles: number, most: number): number {
    let n = most;
    if (!this.isHalted) {
      for (const l of this.lanes) {
        n = Math.min(n, l.still(cycles, n));
      }
    }
    return n;
  }

  /** `n` such strides at once: what `advance` would count in them. */
  pass(cycles: number, n: number): void {
    if (this.isHalted) {
      return;
    }
    let live = 0;
    for (const [t, l] of this.lanes.entries()) {
      const waits = l.over || l.core.intc.parked,
        done = l.pass(cycles, n);
      if (!waits) {
        live++;
        this.did(t, done);
      }
    }
    if (live > 0) {
      this.cycleNo += n * cycles;
      this.bump(Counter.Cycles, n * cycles);
    }
  }

  /** The timers count and the parked threads that something waits for wake. Returns how many threads run. */
  private wake(cycles: number): number {
    let live = 0;
    for (const { core, over } of this.lanes) {
      core.timer.pass(cycles);
      const { intc } = core;
      if (intc.parked && intc.wakes) {
        intc.parked = false;
      }
      if (intc.parked) {
        intc.parkedCycles += cycles;
      } else if (!over) {
        live++;
      }
    }
    return live;
  }

  /** The turn of thread `t`: what stops it between two instructions, then those that are due. Returns how many it did. */
  private turn(l: Lane, t: number, cycles: number): number {
    const { intc, mpu, mmu } = l.core,
      line = intc.next();
    if (mpu.tripped) {
      mpu.tripped = false;
      mpu.enabled = false;
      l.pc = KERNEL_FAULT;
      l.loop.stir();
    } else if (line >= 0) {
      intc.enter(line, l.pc, 0);
      mmu.enterKernel(); // the handler runs on physical addresses
      l.pc = intc.vector;
      l.loop.stir();
    }
    if (l.loop.sleeps(cycles)) {
      return l.spins(cycles);
    }
    l.wait -= cycles;
    if (l.wait > 0) {
      return 0;
    }
    this.useThread(t);
    this.bus.serve(l.core.index, mpu);
    return this.run(l);
  }

  /** The instructions of a thread that are due: how many it did. */
  private run(l: Lane): number {
    const { intc, mpu } = l.core;
    let n = 0;
    while (l.wait <= 0) {
      l.wait += l.next(this.pacing, this.running, this.v);
      const { pc } = l;
      this.instruction(l);
      n++;
      if (l.over || intc.parked || mpu.tripped || (l.pc < pc && l.loop.again(l.pc))) {
        break;
      }
    }
    return n;
  }

  /** The next instruction of a thread, from its fetch to its register write. */
  private instruction(l: Lane): void {
    const p = this.pool,
      { pc } = l;
    this.fetchPc = pc;
    this.fetchInto(0, pc);
    let next = pc;
    if (p.fault[0] === 0) {
      p.decodeSlot(0);
      p.a[0] = this.regs[p.rs1[0] ?? 0] ?? 0;
      p.b[0] = this.regs[p.rs2[0] ?? 0] ?? 0;
      next = this.execute(0);
    }
    if (p.fault[0] === 0) {
      this.finish(l, next);
      return;
    }
    this.takeFault(0);
    l.pc = this.fetchPc;
    l.over = this.isHalted;
  }

  /** The memory access and the register write of the instruction in slot 0, which goes on at `next`. */
  private finish(l: Lane, next: number): void {
    const p = this.pool,
      op = p.op[0] ?? 0,
      f = OPF[op] ?? 0;
    if ((f & F_MEM) !== 0) {
      this.access(l, op, f);
    }
    if ((f & F.Writes) !== 0 && p.rd[0] !== 0) {
      this.regs[p.rd[0] ?? 0] = p.res[0] ?? 0;
    }
    l.pc = next;
    if ((f & F.Jalr) !== 0 && (f & F.Writes) === 0) {
      l.core.intc.leave(); // iret
    } else if (op === OP_ECALL) {
      l.over = true;
      this.isHalted = this.lanes.every((x) => x.over || x.core.intc.parked);
    }
  }

  private access(l: Lane, op: number, f: number): void {
    const p = this.pool,
      addr = p.addr[0] ?? 0;
    if ((f & F.Store) === 0) {
      p.res[0] = this.load(op, addr);
      return;
    }
    const inRam = addr < this.ramSize,
      word = addr & ~3,
      old = inRam ? this.bus.peek32(word) : 0;
    if ((f & F.Amo) === 0) {
      this.writeStore(op, addr, p.b[0] ?? 0);
    } else {
      this.amoApply(0);
    }
    l.loop.wrote(addr, inRam ? this.bus.peek32(word) - old : null);
  }

  /** The learned pace has what a miss costs in it, and no cache is looked at. */
  // oxlint-disable-next-line eslint/class-methods-use-this -- it replaces the pipelines' own
  protected override missCost(): number {
    return 0;
  }
  // oxlint-disable-next-line eslint/class-methods-use-this, eslint/no-empty-function -- no log: nobody sees this machine
  protected override logMem(): void {}
  // oxlint-disable-next-line eslint/class-methods-use-this, eslint/no-empty-function -- as `logMem`
  protected override logStore(): void {}
  // oxlint-disable-next-line eslint/class-methods-use-this, eslint/no-empty-function -- it is never reset: a power-on puts a new pipeline in
  protected override onReset(): void {}
}
