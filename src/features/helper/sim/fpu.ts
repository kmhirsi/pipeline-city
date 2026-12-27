// The maths coprocessor in the helper slot (HELPER.md) as a memory-mapped device: a stack of eight numbers and one unit that adds, subtracts, multiplies and
// divides them. The CPU hands a number or an operation over with a store and goes on; the unit works for the operation's cycles, and an access that needs it in
// that time holds the CPU on the bus until it is done (the handshake of the old coprocessors). It runs on the CPU's clock.
//
// Numbers are single precision, rounded to nearest. There is one zero (no minus zero) and nothing smaller than 2^-126: the program library the CPU uses without
// the chip (jobs/sim/gen/softfloat.ts) gives the same bits.

import { FPU_BASE, FPU_REG, FPU_SIZE, FPU_STACK, FpuOp, FpuStatus } from '@/core/sim/memmap';
import type { Bus } from '@/core/sim/hw/bus';
import type { Rate } from '@/core/sim/hw/clock';
import type { Device } from '@/core/sim/hw/device';
import type * as fputypes from './fputypes';

/** Operations kept for the view. */
const LOG = 12;
const NAMES: Readonly<Record<number, fputypes.FpuOpName>> = {
  [FpuOp.Add]: 'add',
  [FpuOp.Sub]: 'sub',
  [FpuOp.Mul]: 'mul',
  [FpuOp.Div]: 'div',
};

const word = new DataView(new ArrayBuffer(4));

/** The 32 bits of a number, and the number of 32 bits. */
export function bitsOf(x: number): number {
  word.setFloat32(0, x);
  return word.getUint32(0);
}
export function numberOf(bits: number): number {
  word.setUint32(0, bits >>> 0);
  return word.getFloat32(0);
}

/** The smallest number the unit keeps. */
const TINY = 2 ** -126;

/** A result as the unit rounds it. */
export function rounded(x: number): number {
  const r = Math.fround(x);
  return Math.abs(r) < TINY ? 0 : r;
}

export function compute(op: number, below: number, top: number): number {
  switch (op) {
    case FpuOp.Add: {
      return rounded(below + top);
    }
    case FpuOp.Sub: {
      return rounded(below - top);
    }
    case FpuOp.Mul: {
      return rounded(below * top);
    }
    default: {
      return rounded(below / top);
    }
  }
}

export class FpuPort implements Device {
  readonly name = 'helper';
  readonly base = FPU_BASE;
  readonly size = FPU_SIZE;
  /** Starts stopped; the game runs it at the CPU's rate while the chip is fitted. */
  readonly clock: Rate = { mul: 0, div: 1 };

  private cfg: fputypes.FpuConfig | null = null;
  /** A stack for each program: an address space has its own, so two programs that take turns do not mix their numbers. */
  private readonly stacks = new Map<number, number[]>();
  private error = false;
  /** The operation that runs: the cycles it takes and the cycles left. */
  private op = 0;
  private span = 0;
  private left = 0;
  private operands: [number, number] = [0, 0];
  private result = 0;
  private shown: number[] = [];
  private writeLatch = 0;
  private readLatch = 0;
  private seq = 0;
  private log: fputypes.FpuLogEntry[] = [];
  private busyTicks = 0;
  private ticks = 0;
  /** Totals since power-on. */
  readonly ops: Record<fputypes.FpuOpName, number> = { add: 0, sub: 0, mul: 0, div: 0 };
  waits = 0;

  /** `instant`: operations take no time (the reference interpreter's). */
  constructor(
    private readonly bus: Bus | null,
    readonly instant = false,
  ) {}

  get present(): boolean {
    return this.cfg !== null;
  }
  get isBusy(): boolean {
    return this.left > 0;
  }

  /** Put a chip in the slot (or take it out with null). */
  configure(cfg: fputypes.FpuConfig | null): void {
    if (cfg?.add === this.cfg?.add && cfg?.mul === this.cfg?.mul && cfg?.div === this.cfg?.div) {
      return;
    }
    this.cfg = cfg;
    this.reset();
  }

  /** Power-on: empty stacks, nothing running. */
  reset(): void {
    this.stacks.clear();
    this.error = false;
    this.op = 0;
    this.span = 0;
    this.left = 0;
    this.shown = [];
    this.log = [];
    this.busyTicks = 0;
    this.ticks = 0;
    this.waits = 0;
    for (const k of ['add', 'sub', 'mul', 'div'] as const) {
      this.ops[k] = 0;
    }
  }

  private stack(): number[] {
    const key = this.bus?.space() ?? -1;
    let s = this.stacks.get(key);
    if (!s) {
      s = [];
      this.stacks.set(key, s);
    }
    this.shown = s;
    return s;
  }

  /** The CPU needs the unit now: it waits for the operation that runs. */
  private hold(): void {
    if (this.left > 0 && this.bus) {
      this.bus.stallCycles += this.left;
      this.waits += this.left;
    }
  }

  private push(x: number): void {
    const s = this.stack();
    if (s.length >= FPU_STACK) {
      this.error = true;
      return;
    }
    s.push(x);
  }

  private pop(): number {
    const v = this.stack().pop();
    if (v === undefined) {
      this.error = true;
      return 0;
    }
    return v;
  }

  private start(op: number): void {
    if (!this.cfg) {
      return;
    }
    if (op === FpuOp.Init) {
      this.stack().length = 0;
      this.error = false;
      return;
    }
    if (op < FpuOp.Add || op > FpuOp.Div) {
      this.error = true;
      return;
    }
    const top = this.pop(),
      below = this.pop();
    this.op = op;
    this.operands = [below, top];
    this.result = compute(op, below, top);
    this.push(this.result);
    const name = NAMES[op];
    if (name === undefined) {
      return;
    }
    this.ops[name]++;
    this.span = this.instant ? 0 : this.cfg[name === 'sub' ? 'add' : name];
    // what is left of the operation before this one is waited for on the bus, so this one ends after both
    this.left += this.span;
    this.log.push({ seq: ++this.seq, op: name, a: below, b: top, result: this.result, cycles: this.span });
    if (this.log.length > LOG) {
      this.log.shift();
    }
  }

  read(off: number): number {
    const reg = off & ~3,
      byte = off & 3;
    if (byte === 0) {
      this.readLatch = this.take(reg);
    }
    return (this.readLatch >>> (8 * byte)) & 0xff;
  }

  private take(reg: number): number {
    if (!this.cfg) {
      return 0;
    }
    if (reg === FPU_REG.STATUS) {
      const bits = FpuStatus.Present | (this.left > 0 ? FpuStatus.Busy : 0) | (this.error ? FpuStatus.Error : 0);
      return bits | (this.stack().length << 8);
    }
    if (reg === FPU_REG.POP) {
      this.hold();
      return bitsOf(this.pop());
    }
    if (reg === FPU_REG.POP_INT) {
      this.hold();
      return Math.trunc(this.pop()) >>> 0;
    }
    return 0;
  }

  write(off: number, val: number): void {
    const reg = off & ~3,
      byte = off & 3;
    this.writeLatch = byte === 0 ? val & 0xff : (this.writeLatch | ((val & 0xff) << (8 * byte))) >>> 0;
    // fires on the last byte, when the whole word has landed
    if (byte < 3 || !this.cfg) {
      return;
    }
    if (reg === FPU_REG.PUSH) {
      this.hold();
      this.push(numberOf(this.writeLatch));
    } else if (reg === FPU_REG.PUSH_INT) {
      this.hold();
      // oxlint-disable-next-line unicorn/prefer-math-trunc -- the register is signed: `| 0` wraps the unsigned word to int32
      this.push(rounded(this.writeLatch | 0));
    } else if (reg === FPU_REG.CMD) {
      this.hold();
      this.start(this.writeLatch);
    }
  }

  get resting(): boolean {
    return this.left <= 0;
  }

  skipped(ticks: number): void {
    this.ticks += ticks;
  }

  tick(): void {
    this.ticks++;
    if (this.left > 0) {
      this.left--;
      this.busyTicks++;
    }
  }

  /** The share of the time since the last call the unit has worked, 0..1 (the power model). */
  takeLoad(): number {
    const load = this.ticks > 0 ? this.busyTicks / this.ticks : 0;
    this.ticks = 0;
    this.busyTicks = 0;
    return load;
  }

  /** The chip as the board view draws it, or null without one. */
  view(): fputypes.FpuView | null {
    const { cfg } = this;
    if (!cfg) {
      return null;
    }
    const running = this.left > 0 ? NAMES[this.op] : undefined;
    return {
      stack: [...this.shown],
      op: running ?? null,
      left: this.left,
      span: this.span,
      a: this.operands[0],
      b: this.operands[1],
      result: this.result,
      error: this.error,
      ops: { ...this.ops },
      waits: this.waits,
      log: this.log.map((e) => ({ ...e })),
      cycles: { add: cfg.add, mul: cfg.mul, div: cfg.div },
    };
  }
}
