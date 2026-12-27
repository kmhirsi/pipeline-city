// Code with fractions, written once and built two ways: for the maths coprocessor (stores and loads of its registers) or for the CPU alone (calls into the
// soft-float library). The steps are those of a stack machine, as the chip is: `ld` puts a number on the stack, an operation takes two and leaves one, `st`
// takes one off. What the stack holds is known when the code is built, so the CPU-only version keeps no stack: a variable or a fixed number is read when an
// operation wants it, the last answer waits in `a0`, one more in `s2`, and only the ones after that go to RAM.

import { FPU_BASE, FPU_REG, FpuOp } from '@/core/sim/memmap';
import { bitsOf } from '@/features/helper/sim/fpu';
import { BUF_BASE } from './build';
import type * as buildTypes from './build';
import { OPS } from './floatref';
import type * as floatrefTypes from './floatref';
import { softAdd, softDiv, softFromInt, softMul, softToInt } from './softfloat';

/** Where the CPU-only version puts the numbers it has no register for, after the variables; the address of place `k`. */
const STACK_AT = 0x80;
const slot = (k: number): number => STACK_AT + 4 * k;

/** Where the CPU-only version finds a number that is on the stack: a variable (its offset), a fixed number (its bits), a register, or a place in RAM. */
type Held = { at: 'var' | 'fixed'; v: number } | { at: 'a0' | 's2' } | { at: 'ram'; v: number };

/**
 * The writer of a program's fraction steps. `s2` holds the coprocessor's address (with one), `s3` the address of the variables: the program leaves both alone.
 * Every register but the saved ones (`s0`, `s1`) is lost over a step.
 */
export class FloatCode {
  private readonly at = new Map<string, number>();
  private readonly stack: Held[] = [];
  /** The variable `a0` still holds a copy of (its offset), within one list of steps. */
  private copy = -1;
  private readonly lib = new Map<string, string>();

  constructor(
    private readonly b: buildTypes.Builder,
    private readonly fpu: boolean,
  ) {
    b.emit(`li s3, ${BUF_BASE}`);
    if (fpu) {
      b.emit(`li s2, ${FPU_BASE}`, `li t0, ${FpuOp.Init}`, `sw t0, ${FPU_REG.CMD}(s2)`);
    }
  }

  private place(name: string): number {
    let at = this.at.get(name);
    if (at === undefined) {
      at = 4 * this.at.size;
      this.at.set(name, at);
    }
    return at;
  }

  private kernel(name: string, make: (ns: string) => ReturnType<typeof softMul>): string {
    let ns = this.lib.get(name);
    if (ns === undefined) {
      const made = make(this.b.ns(name));
      ns = this.b.add(made);
      this.lib.set(name, ns);
    }
    return ns;
  }

  steps(...list: floatrefTypes.FloatStep[]): void {
    this.copy = -1;
    for (const s of list) {
      if (this.fpu) {
        this.chip(s);
      } else {
        this.soft(s);
      }
    }
  }

  private chip(s: floatrefTypes.FloatStep): void {
    const { b } = this;
    if (typeof s === 'string') {
      b.emit(`li t0, ${OPS[s]}`, `sw t0, ${FPU_REG.CMD}(s2)`);
    } else if ('ld' in s) {
      b.emit(`lw t0, ${this.place(s.ld)}(s3)`, `sw t0, ${FPU_REG.PUSH}(s2)`);
    } else if ('k' in s) {
      b.emit(`li t0, ${bitsOf(s.k)}`, `sw t0, ${FPU_REG.PUSH}(s2)`);
    } else if ('int' in s) {
      b.emit(`sw ${s.int}, ${FPU_REG.PUSH_INT}(s2)`);
    } else if ('st' in s) {
      b.emit(`lw t0, ${FPU_REG.POP}(s2)`, `sw t0, ${this.place(s.st)}(s3)`);
    } else {
      b.emit(`lw ${s.toInt}, ${FPU_REG.POP_INT}(s2)`);
    }
  }

  private soft(s: floatrefTypes.FloatStep): void {
    const { b, stack } = this;
    if (typeof s === 'string') {
      const top = this.take(),
        below = this.take();
      this.saveA0();
      if (top.at === 'a0') {
        b.emit('mv a1, a0');
        this.fetch(below, 'a0');
      } else {
        this.fetch(below, 'a0');
        this.fetch(top, 'a1');
      }
      this.call(this.routine(s));
      stack.push({ at: 'a0' });
    } else if ('ld' in s) {
      stack.push({ at: 'var', v: this.place(s.ld) });
    } else if ('k' in s) {
      stack.push({ at: 'fixed', v: bitsOf(s.k) });
    } else if ('int' in s) {
      this.saveA0();
      b.emit(`mv a0, ${s.int}`);
      this.call(this.kernel('soft_from_int', softFromInt));
      stack.push({ at: 'a0' });
    } else if ('st' in s) {
      this.store(this.place(s.st));
    } else {
      const top = this.take();
      this.saveA0();
      this.fetch(top, 'a0');
      this.call(this.kernel('soft_to_int', softToInt));
      if (s.toInt !== 'a0') {
        b.emit(`mv ${s.toInt}, a0`);
      }
    }
  }

  /** Calls a routine: its answer is in `a0`. */
  private call(name: string): void {
    this.b.emit(`call ${name}`);
    this.copy = -1;
  }

  private take(): Held {
    const h = this.stack.pop();
    if (h === undefined) {
      throw new Error('a step takes a number off an empty stack');
    }
    return h;
  }

  /** Emits the code that brings `h` to the register `to`. */
  private fetch(h: Held, to: 'a0' | 'a1' | 's2' | 't0'): void {
    if (h.at === 'fixed') {
      this.b.emit(`li ${to}, ${h.v}`);
    } else if (h.at === 'var' && h.v === this.copy) {
      if (to !== 'a0') {
        this.b.emit(`mv ${to}, a0`);
      }
    } else if (h.at === 'var' || h.at === 'ram') {
      this.b.emit(`lw ${to}, ${h.v}(s3)`);
    } else if (h.at !== to) {
      this.b.emit(`mv ${to}, ${h.at}`);
    }
    if (to === 'a0' && !(h.at === 'var' && h.v === this.copy)) {
      this.copy = -1;
    }
  }

  /** Moves the number at place `k` of the stack to `s2`, or to RAM when `s2` holds another one. */
  private keep(k: number, h: Held): void {
    if (this.stack.some((x) => x.at === 's2')) {
      const from = h.at === 'a0' ? 'a0' : 't0';
      this.fetch(h, from);
      this.b.emit(`sw ${from}, ${slot(k)}(s3)`);
      this.stack[k] = { at: 'ram', v: slot(k) };
    } else {
      this.fetch(h, 's2');
      this.stack[k] = { at: 's2' };
    }
  }

  /** The step to come needs `a0`: an answer still on the stack there moves away. */
  private saveA0(): void {
    const k = this.stack.findIndex((h) => h.at === 'a0');
    const h = this.stack[k];
    if (h) {
      this.keep(k, h);
    }
  }

  /** The top of the stack into the variable at `v`. Its old value moves away first if it is still on the stack. */
  private store(v: number): void {
    const top = this.take();
    for (const [k, h] of this.stack.entries()) {
      if (h.at === 'var' && h.v === v) {
        this.keep(k, h);
      }
    }
    const from = top.at === 'a0' || top.at === 's2' ? top.at : 't0';
    if (from === 't0') {
      this.fetch(top, 't0');
    }
    this.b.emit(`sw ${from}, ${v}(s3)`);
    if (from === 'a0') {
      this.copy = v;
    } else if (this.copy === v) {
      this.copy = -1;
    }
  }

  private routine(op: keyof typeof OPS): string {
    if (op === 'mul') {
      return this.kernel('soft_mul', softMul);
    }
    if (op === 'div') {
      return this.kernel('soft_div', softDiv);
    }
    const add = this.kernel('soft_add', softAdd);
    return op === 'sub' ? `${add}_sub` : add;
  }
}
