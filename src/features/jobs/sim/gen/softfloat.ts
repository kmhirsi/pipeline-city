// Numbers with a fraction on a CPU that has none: single-precision add, multiply and divide written with whole-number instructions (round to nearest, ties to
// even). This is the library a program uses when no maths coprocessor is fitted, and it gives the same bits as the chip (`features/helper/sim/fpu.ts`). There is
// one zero (no minus zero), nothing smaller than 2^-126, and no infinity: the jobs stay far away from both ends.
//
// A number is sign (bit 31), exponent + 127 (bits 30 to 23) and the 23 low bits of a mantissa whose top bit, always 1, is left out.

import { k } from './kernels';
import type * as kernelsTypes from './kernels';

/** The mantissa of `r` with its top bit, in `r`. */
const mantissa = (r: string, one: string): string[] => [
  `slli ${r}, ${r}, 9`,
  `srli ${r}, ${r}, 9`,
  `or ${r}, ${r}, ${one}`,
];
/** The exponent field of `r`, in `to`. */
const exponent = (to: string, r: string): string[] => [`srli ${to}, ${r}, 23`, `andi ${to}, ${to}, 255`];

const ONE = 0x80_00_00;
const SIGN = 0x80_00_00_00;
/** Where the top bit of a mantissa times 8 sits. */
const TOP = 8 * ONE;

/** a0 = a0 * a1. The 48-bit product of two 24-bit mantissas is made of four 12-bit multiplies. */
// oxlint-disable-next-line eslint/max-lines-per-function -- one assembly routine, read top to bottom
export const softMul = (ns: string): kernelsTypes.Kernel =>
  k({ name: 'soft_mul', ns, mix: ['mul', 'alu', 'branch'] }, [
    ...exponent('t0', 'a0'),
    ...exponent('t1', 'a1'),
    `beq t0, zero, ${ns}_zero`,
    `beq t1, zero, ${ns}_zero`,
    'add a3, t0, t1',
    'addi a3, a3, -127',
    `li t4, ${SIGN}`,
    'xor a2, a0, a1',
    'and a2, a2, t4',
    'andi t1, a0, 4095', // the low 12 bits of each mantissa, then the high 12 with the top bit put back
    'slli a0, a0, 8',
    'or a0, a0, t4',
    'srli t0, a0, 20',
    'andi t3, a1, 4095',
    'slli a1, a1, 8',
    'or a1, a1, t4',
    'srli t2, a1, 20',
    'mul a0, t0, t2', // high x high
    'mul t0, t0, t3',
    'mul t2, t1, t2',
    'add t0, t0, t2', // the two middle ones
    'mul t1, t1, t3', // low x low
    'srli t2, t0, 12',
    'add a0, a0, t2',
    'andi t0, t0, 4095',
    'slli t0, t0, 12',
    'add t1, t1, t0',
    'srli t2, t1, 24',
    'add a0, a0, t2', // a0: the high 24 bits, t1: the low 24
    'slli t1, t1, 8',
    `li t2, ${ONE}`,
    `bltu a0, t2, ${ns}_shift`,
    'addi a3, a3, 1',
    `j ${ns}_round`,
    `${ns}_shift:`,
    'srli t2, t1, 31',
    'slli a0, a0, 1',
    'or a0, a0, t2',
    'slli t1, t1, 1',
    `${ns}_round:`, // t1 is the part cut off, as a share of 2^32
    `bltu t1, t4, ${ns}_pack`,
    `bne t1, t4, ${ns}_up`,
    'andi t3, a0, 1',
    `beq t3, zero, ${ns}_pack`,
    `${ns}_up:`,
    'addi a0, a0, 1',
    `${ns}_pack:`, // a mantissa rounded up to 2^24 carries into the exponent by itself
    `bge zero, a3, ${ns}_zero`,
    'addi a3, a3, -1',
    'slli a3, a3, 23',
    'add a0, a0, a3',
    'or a0, a0, a2',
    'ret',
    `${ns}_zero:`,
    'li a0, 0',
    'ret',
  ]);

/** a0 = a0 + a1, and at `<ns>_sub` a0 = a0 - a1. The smaller number is shifted to the larger one's exponent, with three more bits for the rounding. */
// oxlint-disable-next-line eslint/max-lines-per-function -- one assembly routine, read top to bottom
export const softAdd = (ns: string): kernelsTypes.Kernel =>
  k({ name: 'soft_add', ns, mix: ['alu', 'branch'] }, [
    `j ${ns}_go`,
    `${ns}_sub:`,
    `li t0, ${SIGN}`,
    'xor a1, a1, t0',
    `${ns}_go:`,
    'slli t1, a1, 1',
    `beq t1, zero, ${ns}_done`,
    'slli t0, a0, 1',
    `bne t0, zero, ${ns}_both`,
    'mv a0, a1',
    `${ns}_done:`,
    'ret',
    `${ns}_both:`,
    `bltu t0, t1, ${ns}_swap`,
    'srli a3, t0, 24',
    'srli t1, t1, 24',
    `${ns}_order:`, // |a0| >= |a1|, their exponents in a3 and t1
    'sub t1, a3, t1',
    'li t2, 26',
    `bge t1, t2, ${ns}_done`,
    'xor t3, a0, a1',
    `li t4, ${SIGN}`,
    'and a2, a0, t4',
    ...['a0', 'a1'].flatMap((r) => [`slli ${r}, ${r}, 8`, `or ${r}, ${r}, t4`, `srli ${r}, ${r}, 5`]), // the mantissa times 8
    `beq t1, zero, ${ns}_lined`,
    'srl t2, a1, t1',
    'sll t0, t2, t1',
    'sub t0, a1, t0', // what the shift dropped
    'sltu t0, zero, t0',
    'or a1, t2, t0',
    `${ns}_lined:`,
    `blt t3, zero, ${ns}_apart`,
    'add a0, a0, a1',
    `li t0, ${2 * TOP}`,
    `bltu a0, t0, ${ns}_round`,
    'andi t0, a0, 1',
    'srli a0, a0, 1',
    'or a0, a0, t0',
    'addi a3, a3, 1',
    `j ${ns}_round`,
    `${ns}_apart:`,
    'sub a0, a0, a1',
    `beq a0, zero, ${ns}_done`,
    `li t4, ${TOP}`,
    `bgeu a0, t4, ${ns}_round`,
    `${ns}_norm:`,
    'slli a0, a0, 1',
    'addi a3, a3, -1',
    `bltu a0, t4, ${ns}_norm`,
    `${ns}_round:`,
    'andi t0, a0, 7',
    'srli a0, a0, 3',
    'li t1, 4',
    `bltu t0, t1, ${ns}_pack`,
    `bne t0, t1, ${ns}_up`,
    'andi t2, a0, 1',
    `beq t2, zero, ${ns}_pack`,
    `${ns}_up:`,
    'addi a0, a0, 1',
    `${ns}_pack:`,
    `bge zero, a3, ${ns}_zero`,
    'addi a3, a3, -1',
    'slli a3, a3, 23',
    'add a0, a0, a3',
    'or a0, a0, a2',
    'ret',
    `${ns}_zero:`,
    'li a0, 0',
    'ret',
    `${ns}_swap:`,
    'mv t2, a0',
    'mv a0, a1',
    'mv a1, t2',
    'srli a3, t1, 24',
    'srli t1, t0, 24',
    `j ${ns}_order`,
  ]);

/** a0 = a0 / a1, a bit of the answer per turn: 25 compare-and-subtract steps. a1 is not zero. */
export const softDiv = (ns: string): kernelsTypes.Kernel =>
  k({ name: 'soft_div', ns, mix: ['alu', 'branch'] }, [
    ...exponent('t0', 'a0'),
    ...exponent('t1', 'a1'),
    `beq t0, zero, ${ns}_zero`,
    'sub a3, t0, t1',
    'addi a3, a3, 127',
    `li t4, ${SIGN}`,
    'xor a2, a0, a1',
    'and a2, a2, t4',
    `li t4, ${ONE}`,
    ...mantissa('a0', 't4'),
    ...mantissa('a1', 't4'),
    `bgeu a0, a1, ${ns}_start`,
    'slli a0, a0, 1',
    'addi a3, a3, -1',
    `${ns}_start:`,
    'li t0, 1', // the 1 runs ahead of the bits: 25 turns are done when it is at bit 25
    `li t1, ${4 * ONE}`,
    `${ns}_bit:`,
    'slli t0, t0, 1',
    `bltu a0, a1, ${ns}_no`,
    'sub a0, a0, a1',
    'addi t0, t0, 1',
    `${ns}_no:`,
    'slli a0, a0, 1',
    `bltu t0, t1, ${ns}_bit`,
    'andi t2, t0, 1', // the last bit rounds: a tie cannot happen in a division
    'srli a0, t0, 1',
    'add a0, a0, t2',
    `bge zero, a3, ${ns}_zero`,
    'addi a3, a3, -3', // the 1 that ran ahead counts for two
    'slli a3, a3, 23',
    'add a0, a0, a3',
    'or a0, a0, a2',
    'ret',
    `${ns}_zero:`,
    'li a0, 0',
    'ret',
  ]);

/** a0 = the whole number a0 (up to 2^24 either way) as a number with a fraction. */
export const softFromInt = (ns: string): kernelsTypes.Kernel =>
  k({ name: 'soft_from_int', ns, mix: ['alu', 'branch'] }, [
    `beq a0, zero, ${ns}_done`,
    'li a2, 0',
    `bge a0, zero, ${ns}_abs`,
    'sub a0, zero, a0',
    `li a2, ${SIGN}`,
    `${ns}_abs:`,
    'li a3, 150',
    `li t4, ${ONE}`,
    `${ns}_norm:`,
    `bgeu a0, t4, ${ns}_pack`,
    'slli a0, a0, 1',
    'addi a3, a3, -1',
    `j ${ns}_norm`,
    `${ns}_pack:`,
    'addi a3, a3, -1',
    'slli a3, a3, 23',
    'add a0, a0, a3',
    'or a0, a0, a2',
    `${ns}_done:`,
    'ret',
  ]);

/** a0 = the whole part of the number a0 (below 2^24 either way), rounded towards zero. */
export const softToInt = (ns: string): kernelsTypes.Kernel =>
  k({ name: 'soft_to_int', ns, mix: ['alu', 'branch'] }, [
    ...exponent('t0', 'a0'),
    'mv t1, a0',
    `li t4, ${ONE}`,
    ...mantissa('a0', 't4'),
    'li t2, 150',
    'sub t2, t2, t0', // how far the point sits from the right
    'li t3, 24',
    `blt t2, t3, ${ns}_shift`,
    'li a0, 0',
    'ret',
    `${ns}_shift:`,
    'srl a0, a0, t2',
    `bge t1, zero, ${ns}_done`,
    'sub a0, zero, a0',
    `${ns}_done:`,
    'ret',
  ]);
