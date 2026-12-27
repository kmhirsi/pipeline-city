// The steps of a program that works with fractions, and the same steps worked out in TypeScript: the answer the program has to print (floatcode.ts writes the
// program itself).

import { FpuOp } from '@/core/sim/memmap';
import { compute, rounded } from '@/features/helper/sim/fpu';
import { must } from '../../../cpu/sim/must';

export type FloatStep =
  | { ld: string }
  /** A number written into the program. */
  | { k: number }
  /** The whole number in a register, converted. */
  | { int: string }
  | 'add'
  | 'sub'
  | 'mul'
  | 'div'
  | { st: string }
  /** Take the whole part into a register. */
  | { toInt: string };

export const OPS = { add: FpuOp.Add, sub: FpuOp.Sub, mul: FpuOp.Mul, div: FpuOp.Div } as const;

/** The same steps worked out in TypeScript: the answer a program has to print. `ints` holds the registers the steps read and write. */
export class FloatRef {
  readonly vars = new Map<string, number>();
  readonly ints = new Map<string, number>();
  private readonly stack: number[] = [];

  steps(...list: FloatStep[]): void {
    for (const s of list) {
      this.step(s);
    }
  }

  private pop(): number {
    return must(this.stack.pop(), 'number on the stack');
  }

  private step(s: FloatStep): void {
    if (typeof s === 'string') {
      const top = this.pop();
      this.stack.push(compute(OPS[s], this.pop(), top));
    } else if ('ld' in s) {
      this.stack.push(must(this.vars.get(s.ld), `variable ${s.ld}`));
    } else if ('k' in s) {
      this.stack.push(rounded(s.k));
    } else if ('int' in s) {
      const whole = must(this.ints.get(s.int), `register ${s.int}`);
      this.stack.push(rounded(whole));
    } else if ('st' in s) {
      this.vars.set(s.st, this.pop());
    } else {
      this.ints.set(s.toInt, Math.trunc(this.pop()));
    }
  }
}
