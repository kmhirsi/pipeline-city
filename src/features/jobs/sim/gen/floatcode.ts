// Code with fractions, written once and built two ways: for the maths coprocessor (stores and loads of its registers) or for the CPU alone (calls into the
// soft-float library). The steps are those of a stack machine, as the chip is: `ld` puts a number on the stack, an operation takes two and leaves one, `st`
// takes one off. Where a number sits on the stack is known when the code is built, so the CPU-only version keeps the stack at fixed places in RAM.

import { FPU_BASE, FPU_REG, FpuOp } from '@/core/sim/memmap';
import { bitsOf } from '@/features/helper/sim/fpu';
import { BUF_BASE } from './build';
import type * as buildTypes from './build';
import { OPS } from './floatref';
import type * as floatrefTypes from './floatref';
import { softAdd, softDiv, softFromInt, softMul, softToInt } from './softfloat';

/** Where the CPU-only version keeps its stack, after the variables; the address of place `k`. */
const STACK_AT = 0x80;
const slot = (k: number): number => STACK_AT + 4 * k;

/**
 * The writer of a program's fraction steps. `s2` holds the coprocessor's address (with one), `s3` the address of the variables: the program leaves both alone.
 * Every register but the saved ones (`s0`, `s1`) is lost over a step.
 */
export class FloatCode {
  private readonly at = new Map<string, number>();
  private depth = 0;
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
    const { b } = this;
    if (typeof s === 'string') {
      this.depth--;
      const to = slot(this.depth - 1);
      b.emit(`lw a0, ${to}(s3)`, `lw a1, ${to + 4}(s3)`, `call ${this.routine(s)}`, `sw a0, ${to}(s3)`);
    } else if ('ld' in s) {
      b.emit(`lw t0, ${this.place(s.ld)}(s3)`, `sw t0, ${slot(this.depth++)}(s3)`);
    } else if ('k' in s) {
      b.emit(`li t0, ${bitsOf(s.k)}`, `sw t0, ${slot(this.depth++)}(s3)`);
    } else if ('int' in s) {
      b.emit(
        `mv a0, ${s.int}`,
        `call ${this.kernel('soft_from_int', softFromInt)}`,
        `sw a0, ${slot(this.depth++)}(s3)`,
      );
    } else if ('st' in s) {
      b.emit(`lw t0, ${slot(--this.depth)}(s3)`, `sw t0, ${this.place(s.st)}(s3)`);
    } else {
      b.emit(`lw a0, ${slot(--this.depth)}(s3)`, `call ${this.kernel('soft_to_int', softToInt)}`, `mv ${s.toInt}, a0`);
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
