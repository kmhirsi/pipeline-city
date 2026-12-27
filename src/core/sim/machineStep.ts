import { KERNEL_FAULT, SMT_LOAD_SHARE } from './memmap';
import type { Bus } from './hw/bus';
import type { Engine } from './engine';

type Core = NonNullable<Engine['activeCore']>;

/** The cycle count the cores share (the L2's, docs/MULTICORE.md); the step order rotates with it. */
export interface CycleCount {
  now: number;
}

/** The first logical core of its hardware core, the one the machine steps for it. */
export function isPrimary(c: Core): boolean {
  const t = c.engine?.threads;
  return !t || t[0] === c;
}

/** What the hardware core of primary `c` adds to `Machine.busyCores`: 0 when it halted or every thread of it is parked. */
export function coreLoad(c: Core): number {
  const e = c.engine;
  if (!e || e.halted) {
    return 0;
  }
  const live = (e.threads ?? [c]).filter((t) => !t.intc.parked).length;
  return live > 0 ? 1 + SMT_LOAD_SHARE * (live - 1) : 0;
}

/**
 * An interrupt for core `c` if the engine is between instructions (otherwise stop fetching so it gets there), and the jump to the kernel's fault handler after
 * a write to protected memory or an instruction that cannot be done (the OS ends the job). `draining` is a parked core finishing what it has in flight: it takes neither.
 */
function trap(e: Engine, c: Core, draining: boolean): void {
  const { intc, mpu, mmu } = c;
  // (the fault goes first: a handler started now would come back to a job that is over)
  if (!draining && !mpu.tripped && e.drained !== undefined && e.holdFetch && e.redirect) {
    const line = intc.next();
    if (line < 0) {
      e.holdFetch(false);
      c.irqWait = 0;
    } else if (e.drained) {
      intc.enter(line, e.pc, c.irqWait);
      e.note?.({ kind: 8, a: line, b: e.pc, c: intc.vector }); // Ev.Irq
      mmu.enterKernel(); // the handler runs on physical addresses
      e.redirect(intc.vector);
      e.holdFetch(false);
      c.irqWait = 0;
    } else {
      e.holdFetch(true);
      c.irqWait++;
    }
  }
  // A job wrote to protected memory, or ran an instruction that cannot be done: stop fetching until the pipeline is empty, then send the CPU to the kernel's fault handler (the OS ends the job).
  if (mpu.tripped && e.drained !== undefined && e.holdFetch && e.redirect) {
    if (e.drained) {
      mpu.tripped = false;
      mpu.enabled = false;
      e.redirect(KERNEL_FAULT);
      e.holdFetch(false);
    } else {
      e.holdFetch(true);
    }
  }
}

/** A core that did nothing in its last cycle but count it as parked, and will do the same in the next ones until the interrupt controllers change. */
interface Rest {
  core: Core;
  engine: Engine;
  /** `IntcHub.version` when it was seen to rest. */
  version: number;
  /** The threads that count the cycle. */
  counting: readonly Core[];
  /** The core the bus is left serving. */
  served: Core;
}

/** One CPU cycle of a machine's cores: interrupts, parked cores, threads and protection faults. */
export class CoreStepper {
  /** The rest of each core (by its index), or null for one that has to be stepped. */
  private readonly rests: (Rest | null)[] = [];
  /** The threads that only counted as parked in the cycle of the core that was just stepped, or null when it did more. */
  private idled: readonly Core[] | null = null;

  constructor(
    private readonly bus: Bus,
    private readonly hub: { readonly version: number },
  ) {}

  /** One CPU cycle: every core in turn (index order, rotating with a shared L2), so the same save gives the same cycles. */
  step(cores: readonly Core[], mem: CycleCount | null): void {
    const n = cores.length,
      [only] = cores;
    if (n === 1 && only) {
      this.stepOrRest(only, 0); // (a swapped-in CPU must not inherit the old core index)
      return;
    }
    // With a shared L2 the cores that miss in the same cycle are served one per cycle in rotation, starting at cycle % cores: the step order rotates so no core is starved.
    const first = mem ? mem.now % n : 0;
    for (let i = 0; i < n; i++) {
      const k = first + i < n ? first + i : first + i - n,
        c = cores[k];
      if (c) {
        this.stepOrRest(c, k);
      }
    }
    if (mem) {
      mem.now++;
    }
  }

  /** The cycle of core `k`: only counted while the core rests. */
  private stepOrRest(c: Core, k: number): void {
    const rest = this.rests[k];
    if (rest?.version === this.hub.version && rest.core === c && rest.engine === c.engine) {
      for (const t of rest.counting) {
        t.intc.parkedCycles++;
      }
      this.bus.serve(rest.served.index, rest.served.mpu);
      return;
    }
    if (!isPrimary(c)) {
      return; // a thread is stepped with its core
    }
    this.bus.serve(k, c.mpu);
    this.idled = null;
    this.stepCore(c);
    this.rests[k] = this.idled === null ? null : this.restOf(c, this.idled);
  }

  /** The core only counted `idled` as parked: it rests from now on, unless a timer runs. */
  private restOf(c: Core, idled: readonly Core[]): Rest | null {
    const { engine } = c;
    if (!engine || (engine.threads ?? [c]).some((t) => t.timer.interval !== 0)) {
      return null;
    }
    const served = engine.concurrent === true ? (idled.at(-1) ?? c) : c;
    return { core: c, engine, version: this.hub.version, counting: idled, served };
  }

  /**
   * One CPU cycle of a core: take a deliverable interrupt if the engine is between instructions, otherwise stop fetching so it gets
   * there (the pipeline drains, which is the interrupt latency), then step the engine. A handler starts at `intc.vector`
   * and returns with `iret`. A halted engine (ecall) takes none.
   */
  private stepCore(p: Core): void {
    const e = p.engine;
    if (!e || e.halted) {
      return;
    }
    if (e.concurrent === true && e.threads) {
      this.stepSmt(p, e, e.threads);
      return;
    }
    // With threads, the core being served is the one the engine fetches for; a core with nothing to fetch for still counts its misses down.
    const c = this.coreToStep(p, e);
    if (!c) {
      return;
    }
    const { intc } = c;
    // A parked core stops fetching, lets what is already in the pipeline finish, and then is not stepped at all (it draws idle power) until a
    // line that is not masked is pending; the interrupt itself is taken below, if interrupts are on.
    let draining = false;
    if (intc.parked) {
      if (intc.wakes) {
        intc.parked = false;
      } else {
        e.holdFetch?.(true);
        if (e.drained !== false) {
          this.idleParked(p, e, c);
          return;
        }
        draining = true;
      }
    }
    // Protected mode charges extra cycles per RAM access (the TPM's encryption): the CPU waits them out.
    if (p.cpuStall > 0) {
      p.cpuStall--;
      return;
    }
    trap(e, c, draining);
    this.runEngine(e, p);
  }

  /** A cycle of a drained, parked core: it counts as parked, and another thread takes the core. */
  private idleParked(p: Core, e: Engine, c: Core): void {
    c.intc.parkedCycles++;
    if (!e.threads) {
      this.idled = [c];
      return;
    }
    e.yieldThread?.();
    if (e.waiting === true) {
      this.runEngine(e, p);
    }
  }

  /**
   * One cycle of a core whose threads all run at once (full SMT): every thread's timer counts and a parked one wakes if a line is pending, then each thread
   * takes its own interrupt once its share of the pipeline has drained (the other thread goes on meanwhile), and the engine steps once. A core with every
   * thread parked and drained is not stepped at all.
   */
  private stepSmt(p: Core, e: Engine, ts: readonly Core[]): void {
    for (const t of ts) {
      t.timer.step();
      if (t.intc.parked && t.intc.wakes) {
        t.intc.parked = false;
      }
    }
    if (p.cpuStall > 0) {
      p.cpuStall--;
      return;
    }
    let busy = false;
    for (let t = 0; t < ts.length; t++) {
      const c = ts[t];
      if (!c || e.threadHalted?.(t) === true) {
        continue;
      }
      e.selectThread?.(t);
      this.bus.serve(c.index, c.mpu);
      let draining = false;
      if (c.intc.parked) {
        e.holdFetch?.(true);
        if (e.drained !== false) {
          c.intc.parkedCycles++;
          continue;
        }
        draining = true;
      }
      busy = true;
      trap(e, c, draining);
    }
    if (busy) {
      this.runEngine(e, p);
    } else {
      this.idled = ts.filter((_, t) => e.threadHalted?.(t) !== true);
    }
  }

  /** One engine step with the guard on; the stall it asked for is its hardware core's. */
  private runEngine(e: Engine, p: Core): void {
    this.bus.guardOn = true;
    try {
      e.step();
    } finally {
      this.bus.guardOn = false;
    }
    if (this.bus.stallCycles > 0) {
      p.cpuStall += this.bus.stallCycles;
      this.bus.stallCycles = 0;
    }
  }

  /** The core a step serves: `p` itself (its timer stepped) without threads, else the thread picked for it (null for none), served on the bus. */
  private coreToStep(p: Core, e: Engine): Core | null {
    if (!e.threads) {
      p.timer.step();
      return p;
    }
    const a = this.pickThread(p, e, e.threads);
    if (a) {
      this.bus.serve(a.index, a.mpu);
    }
    return a;
  }

  /**
   * The threads of one hardware core for this cycle: every thread's timer counts and a parked one wakes if a line is pending; a thread that has an
   * interrupt to take asks for the core. Returns the thread the engine fetches for, or null (every thread waits: parked, ended or on a miss).
   */
  private pickThread(p: Core, e: Engine, ts: readonly Core[]): Core | null {
    for (const t of ts) {
      t.timer.step();
      if (t.intc.parked && t.intc.wakes) {
        t.intc.parked = false;
      }
    }
    const a = e.activeCore ?? null;
    for (const t of ts) {
      if (t !== a && !t.intc.parked && t.intc.next() >= 0) {
        e.switchTo?.(t);
        break;
      }
    }
    if (a) {
      return a;
    }
    if (e.waiting === true || ts.some((t) => !t.intc.parked)) {
      this.runEngine(e, p);
    } else {
      for (const t of ts) {
        t.intc.parkedCycles++;
      }
      this.idled = ts;
    }
    return null;
  }
}
