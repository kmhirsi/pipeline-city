import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { digit, digitRows, partsOf } from './fpusteps';

describe("the coprocessor's digits", () => {
  it('takes a number apart', () => {
    expect(partsOf(-1.5)).toStrictEqual({ minus: true, exp: 0, digits: 0xc0_00_00 });
    expect(partsOf(0).digits).toBe(0);
  });

  it.each([
    { op: 'add', a: 10, b: 0.25, row: 2 },
    { op: 'sub', a: 700, b: 33.5, row: 2 },
    { op: 'add', a: 3, b: 3, row: 2 },
    { op: 'mul', a: 12, b: 12, row: 5 },
    { op: 'div', a: 7, b: 2, row: 5 },
    { op: 'div', a: 1, b: 8, row: 5 },
  ] as const)('ends $a $op $b with the digits of the answer', ({ op, a, b, row }) => {
    const answer = { add: a + b, sub: a - b, mul: a * b, div: a / b }[op];
    const last = must(digitRows({ op, a, b }, 1)[row], 'last row');
    // (the shift that brings the top digit to the front is the next step of the unit)
    const front = last * 2 ** Math.round(Math.log2(partsOf(answer).digits / last));
    expect(front).toBe(partsOf(answer).digits);
  });

  it('fills the rows one after the other', () => {
    expect(digitRows({ op: 'mul', a: 3, b: 5 }, 0)).toStrictEqual([null, null, null, null, null, null]);
    expect(digitRows({ op: 'mul', a: 3, b: 5 }, 0.5).filter((r) => r !== null)).toHaveLength(3);
  });

  it('reads a digit from the top', () => {
    expect([0, 1, 2].map((k) => digit(0xa0_00_00, k))).toStrictEqual([true, false, true]);
  });
});
