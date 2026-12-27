// What each GPU instruction does to the reference machine (ref.ts, which keeps the timing and the step record). It runs some thousand times in each tick of a
// busy card, so nothing here makes an object or a closure for one instruction but the addresses of a vld / vst.

import { GpuFault } from './fault';
import * as isa from './isa';

/** Words of card memory a popup shows around the address an instruction touched. */
const GPU_AROUND = 9;

/** The words a vld / vst moved, as the card memory held them when it ran. */
export interface GpuMemTouch {
  /** Byte address and word moved for each active lane (same order). */
  addrs: number[];
  data: number[];
  /** The words of memory around the first address (`GPU_AROUND` of them from byte address `at`), after the instruction. */
  at: number;
  around: number[];
}

/** The machine state an instruction works on. */
interface OpState {
  readonly lanes: number;
  readonly mem: Uint32Array;
  readonly regs: readonly Int32Array[];
  readonly stack: number[];
  /** What `lane` gives lane 0. */
  readonly laneBase: number;
  /** The mask with every lane set. */
  readonly all: number;
  readonly pc: number;
  mask: number;
  halted: boolean;
  /** The byte addresses that a vld / vst touched, one for each active lane. */
  lastAddrs: readonly number[];
}

type Instr = Readonly<isa.GpuInstr>;
/** Runs an instruction under the mask that the machine has; returns the pc it goes on at. */
export type Run = (m: OpState, i: Instr) => number;
type Fn = (a: number, b: number) => number;

function register(m: OpState, r: number): Int32Array {
  const v = m.regs[r];
  if (!v) {
    throw new GpuFault(m.pc, `no register ${r}`);
  }
  return v;
}

const isActive = (mask: number, l: number): boolean => ((mask >>> l) & 1) === 1;

const withRegister =
  (f: Fn): Run =>
  (m, i) => {
    const a = register(m, i.rs1),
      b = register(m, i.rs2),
      d = register(m, i.rd),
      { mask, lanes } = m;
    for (let l = 0; l < lanes; l++) {
      if (isActive(mask, l)) {
        d[l] = f(a[l] ?? 0, b[l] ?? 0);
      }
    }
    return m.pc + 4;
  };

const withImmediate =
  (f: Fn): Run =>
  (m, i) => {
    const a = register(m, i.rs1),
      d = register(m, i.rd),
      { mask, lanes } = m,
      { imm } = i;
    for (let l = 0; l < lanes; l++) {
      if (isActive(mask, l)) {
        d[l] = f(a[l] ?? 0, imm);
      }
    }
    return m.pc + 4;
  };

const compare =
  (cmp: (a: number, b: number) => boolean): Run =>
  (m, i) => {
    const a = register(m, i.rs1),
      b = register(m, i.rs2),
      { mask, lanes } = m;
    let next = 0;
    for (let l = 0; l < lanes; l++) {
      if (isActive(mask, l) && cmp(a[l] ?? 0, b[l] ?? 0)) {
        next |= 1 << l;
      }
    }
    m.mask = next >>> 0;
    return m.pc + 4;
  };

/** The words that the last vld / vst moved, or undefined when no lane was active. */
export function touched({ mem, lastAddrs }: OpState): GpuMemTouch | undefined {
  const [head] = lastAddrs;
  if (head === undefined) {
    return undefined;
  }
  const first = Math.max(0, Math.min((head >>> 2) - (GPU_AROUND >> 1), mem.length - GPU_AROUND)),
    end = Math.min(first + GPU_AROUND, mem.length);
  const addrs: number[] = [],
    data: number[] = [],
    around: number[] = [];
  for (const a of lastAddrs) {
    addrs.push(a);
    // oxlint-disable-next-line unicorn/prefer-math-trunc -- `| 0` reads the unsigned word as signed; Math.trunc would not
    data.push((mem[a >>> 2] ?? 0) | 0);
  }
  for (let w = first; w < end; w++) {
    around.push(mem[w] ?? 0);
  }
  return { addrs, data, at: first * 4, around };
}

/** A vld or vst: each active lane in turn moves the word at `base + imm` between card memory and its lane of `data`. */
function access(m: OpState, i: Instr, { data, store }: { data: Int32Array; store: boolean }): number {
  const base = register(m, i.rs1),
    { mask, lanes, mem } = m,
    addrs: number[] = [];
  for (let l = 0; l < lanes; l++) {
    if (isActive(mask, l)) {
      // unsigned: a negative address wraps far past the end of memory
      const a = ((base[l] ?? 0) + i.imm) >>> 0;
      if (a % 4 !== 0 || a / 4 >= mem.length) {
        throw new GpuFault(m.pc, `lane ${l}: ${i.name} at 0x${a.toString(16)} is outside card memory or misaligned`);
      }
      addrs.push(a);
      if (store) {
        mem[a >>> 2] = data[l] ?? 0;
      } else {
        data[l] = mem[a >>> 2] ?? 0;
      }
    }
  }
  m.lastAddrs = addrs;
  return m.pc + 4;
}

const emptyStack = (m: OpState, i: Instr): Error => new GpuFault(m.pc, `${i.name} with an empty mask stack`);

const mpush: Run = (m) => {
  if (m.stack.length >= isa.GPU_MASK_DEPTH) {
    throw new GpuFault(m.pc, 'mask stack overflow');
  }
  m.stack.push(m.mask);
  return m.pc + 4;
};

const mpop: Run = (m, i) => {
  const t = m.stack.pop();
  if (t === undefined) {
    throw emptyStack(m, i);
  }
  m.mask = t;
  return m.pc + 4;
};

const melse: Run = (m, i) => {
  const t = m.stack.at(-1);
  if (t === undefined) {
    throw emptyStack(m, i);
  }
  m.mask = (t & ~m.mask & m.all) >>> 0;
  return m.pc + 4;
};

const add: Fn = (a, b) => a + b;
const and: Fn = (a, b) => a & b;

/** What each instruction does, by its name. */
export const RUNS: Readonly<Record<string, Run>> = {
  vadd: withRegister(add),
  vsub: withRegister((a, b) => a - b),
  vand: withRegister(and),
  vor: withRegister((a, b) => a | b),
  vxor: withRegister((a, b) => a ^ b),
  vsll: withRegister((a, b) => a << (b & 31)),
  vsrl: withRegister((a, b) => a >>> (b & 31)),
  vsra: withRegister((a, b) => a >> (b & 31)),
  vslt: withRegister((a, b) => (a < b ? 1 : 0)),
  vmul: withRegister((a, b) => Math.imul(a, b)),
  vmin: withRegister((a, b) => Math.min(a, b)),
  vmax: withRegister((a, b) => Math.max(a, b)),
  vaddi: withImmediate(add),
  vandi: withImmediate(and),
  vslli: withImmediate((a, b) => a << b),
  vsrli: withImmediate((a, b) => a >>> b),
  vsrai: withImmediate((a, b) => a >> b),
  vli: withImmediate((_, b) => b),
  lane: (m, i) => {
    const d = register(m, i.rd);
    for (let l = 0; l < m.lanes; l++) {
      if (isActive(m.mask, l)) {
        d[l] = l + m.laneBase;
      }
    }
    return m.pc + 4;
  },
  vld: (m, i) => access(m, i, { data: register(m, i.rd), store: false }),
  vst: (m, i) => access(m, i, { data: register(m, i.rs2), store: true }),
  mseteq: compare((a, b) => a === b),
  msetne: compare((a, b) => a !== b),
  msetlt: compare((a, b) => a < b),
  msetge: compare((a, b) => a >= b),
  mpush,
  mpop,
  melse,
  bar: (m) => m.pc + 4,
  bany: (m, i) => m.pc + (m.mask === 0 ? 4 : i.imm),
  jmp: (m, i) => m.pc + i.imm,
  halt: (m) => {
    m.halted = true;
    return m.pc;
  },
};
