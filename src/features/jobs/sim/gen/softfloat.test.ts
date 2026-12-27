// The soft-float library against the numbers themselves: the CPU without a coprocessor must give the same bits as the chip.
import { describe, expect, it } from 'vitest';
import { assemble } from '@/features/cpu/sim/asm';
import { RefCpu, RefMemory } from '@/features/cpu/sim/ref';
import { FpuOp } from '@/core/sim/memmap';
import { Prng } from '@/core/sim/prng';
import { bitsOf, compute, numberOf } from '@/features/helper/sim/fpu';
import type { Kernel } from './kernels';
import { softAdd, softDiv, softFromInt, softMul, softToInt } from './softfloat';

const IN = 0x40_00,
  OUT = 0x80_00;

/** Runs the routine at `entry` over every pair of operands and returns the words it gives. */
function over(kernel: Kernel, entry: string, pairs: readonly (readonly [number, number])[]): number[] {
  const { program } = assemble(
    [
      `li s1, ${IN}`,
      `li s2, ${OUT}`,
      `li s3, ${pairs.length}`,
      'turn:',
      'lw a0, 0(s1)',
      'lw a1, 4(s1)',
      `call ${entry}`,
      'sw a0, 0(s2)',
      'addi s1, s1, 8',
      'addi s2, s2, 4',
      'addi s3, s3, -1',
      'bne s3, zero, turn',
      'ecall',
      kernel.asm,
    ].join('\n'),
  );
  const cpu = new RefCpu(new RefMemory(64 * 1024));
  cpu.load(program);
  for (const [i, [a, b]] of pairs.entries()) {
    cpu.mem.store32(IN + 8 * i, a);
    cpu.mem.store32(IN + 8 * i + 4, b);
  }
  cpu.run(3_000_000);
  return pairs.map((_, i) => cpu.mem.load32(OUT + 4 * i));
}

/** Pairs of numbers a job could meet: any mantissa, exponents near each other and far apart, equal ones, whole ones, and zero. */
function numbers(count: number): [number, number][] {
  const rng = new Prng(77);
  const one = (e: number): number => ((rng.nextInt(2) << 31) | ((e & 255) << 23) | (rng.nextU32() & 0x7f_ff_ff)) >>> 0;
  const out: [number, number][] = [
    [bitsOf(1), bitsOf(1)],
    [bitsOf(1), bitsOf(-1)],
    [bitsOf(0), bitsOf(3)],
    [bitsOf(3), bitsOf(0)],
    [bitsOf(16_777_215), bitsOf(1)],
    [bitsOf(16_777_216), bitsOf(-0.5)],
  ];
  while (out.length < count) {
    const e = 100 + rng.nextInt(50);
    out.push([one(e), one(e + rng.nextInt(61) - 30)]);
  }
  return out;
}

const PAIRS = numbers(1500);

describe('the soft-float library', () => {
  it.each([
    { name: 'add', op: FpuOp.Add, kernel: softAdd('f'), entry: 'f', pairs: PAIRS },
    { name: 'sub', op: FpuOp.Sub, kernel: softAdd('f'), entry: 'f_sub', pairs: PAIRS },
    { name: 'mul', op: FpuOp.Mul, kernel: softMul('f'), entry: 'f', pairs: PAIRS },
    { name: 'div', op: FpuOp.Div, kernel: softDiv('f'), entry: 'f', pairs: PAIRS.filter(([, b]) => b !== 0) },
  ])('$name gives the bits of the exact answer, rounded', ({ op, kernel, entry, pairs }) => {
    const want = pairs.map(([a, b]) => bitsOf(compute(op, numberOf(a), numberOf(b))));
    expect(over(kernel, entry, pairs)).toStrictEqual(want);
  });

  it('turns whole numbers into fractions and back', () => {
    const ints = [0, 1, -1, 2, 3, 700, -999, 65_535, 8_388_607, 8_388_608, -16_000_000];
    const there = over(
      softFromInt('f'),
      'f',
      ints.map((n) => [n >>> 0, 0]),
    );
    expect(there).toStrictEqual(ints.map((n) => bitsOf(n)));
    const back = [0.4, 0.99, 1, 1.99, -1.99, 1023.7, 5_000_000.5];
    const got = over(
      softToInt('f'),
      'f',
      back.map((x) => [bitsOf(x), 0]),
    );
    // oxlint-disable-next-line unicorn/prefer-math-trunc -- the register is signed: `| 0` wraps the unsigned word to int32
    expect(got.map((n) => n | 0)).toStrictEqual(back.map((x) => Math.trunc(x)));
  });
});
