// What the coprocessor's digits do on the way to an answer, worked out from the numbers themselves, so the die shows the real bits: the two numbers lined up and
// added, the product growing four bits a step, the remainders and the answer of a division bit by bit. Pure.

import type * as fputypes from '../sim/fputypes';
import { bitsOf } from '../sim/fpu';

/** A number taken apart: its sign, its power of two and its 24 digits (the top one always 1; all 0 for zero). */
export interface Parts {
  minus: boolean;
  exp: number;
  digits: number;
}

export function partsOf(x: number): Parts {
  const bits = bitsOf(x),
    exp = (bits >>> 23) & 255;
  return {
    minus: bits >>> 31 === 1,
    exp: exp - 127,
    digits: exp === 0 ? 0 : (bits & 0x7f_ff_ff) | 0x80_00_00,
  };
}

const TOP = 2 ** 24;
/** Rows of digits the unit's array shows. */
export const ROWS = 6;

/** The larger number, the smaller one shifted to its size, and the sum (or the difference). */
function addRows(op: 'add' | 'sub', a: Parts, b: Parts): number[] {
  const [big, small] = a.exp >= b.exp ? [a, b] : [b, a];
  const shifted = Math.floor(small.digits / 2 ** Math.min(40, big.exp - small.exp));
  const apart = a.minus !== (op === 'sub' ? !b.minus : b.minus);
  const sum = apart ? Math.abs(big.digits - shifted) : big.digits + shifted;
  return [big.digits, shifted, sum >= TOP ? Math.floor(sum / 2) : sum];
}

/** The product after 4, 8, ... 24 digits of the second number: its top 24 digits. */
const mulRows = (a: Parts, b: Parts): number[] =>
  Array.from({ length: ROWS }, (_, k) => Math.floor((a.digits * (b.digits % 2 ** (4 * (k + 1)))) / TOP));

/** After `steps` of the 24 compare-and-subtract steps: the last remainders, then the answer's digits so far. */
function divRows(a: Parts, b: Parts, steps: number): number[] {
  let rest = a.digits,
    answer = 0;
  const rests: number[] = [];
  if (rest < b.digits) {
    rest *= 2;
  }
  for (let i = 0; i < steps; i++) {
    const fits = b.digits > 0 && rest >= b.digits;
    answer = answer * 2 + (fits ? 1 : 0);
    rest = (fits ? rest - b.digits : rest) * 2;
    rests.push(Math.floor(rest / 2));
  }
  const shown = rests.slice(-(ROWS - 1));
  return [...shown, ...Array.from({ length: ROWS - 1 - shown.length }, () => 0), answer * 2 ** (24 - steps)];
}

type Sum = Pick<fputypes.FpuLogEntry, 'op' | 'a' | 'b'>;

/** The rows of the digit array `t` (0..1) through the digit step of an operation, 24 bits each, top first; rows not reached yet are left out (null). */
export function digitRows({ op, a, b }: Sum, t: number): (number | null)[] {
  const pa = partsOf(a),
    pb = partsOf(b);
  if (op === 'div') {
    return divRows(pa, pb, Math.round(24 * t));
  }
  const rows = op === 'mul' ? mulRows(pa, pb) : addRows(op, pa, pb),
    reached = Math.ceil(t * rows.length);
  return Array.from({ length: ROWS }, (_, k) => (k < reached ? (rows[k] ?? null) : null));
}

/** Bit `k` of 24 digits, 0 the top one. */
export const digit = (digits: number, k: number): boolean => Math.floor(digits / 2 ** (23 - k)) % 2 === 1;
