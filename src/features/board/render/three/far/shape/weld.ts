// Corners at the same place are one (`soup.ts`).
import { at } from './types';

/** Corners nearer than this (units: 0.03 mm) are one. */
const WELD = 0.5;

/** Places joined by their rounded coordinates: an open table of corner numbers. */
export class Welder {
  private readonly table: Int32Array;
  private readonly mask: number;
  constructor(
    private readonly xyz: Float32Array,
    size: number,
  ) {
    let n = 16;
    while (n < size * 2) {
      n *= 2;
    }
    this.table = new Int32Array(n).fill(-1);
    this.mask = n - 1;
  }

  /** The corner at this place: the one before, or `next`, which takes it. */
  corner([x, y, z]: readonly [number, number, number], next: number): number {
    const { xyz, table, mask } = this,
      a = Math.round(x / WELD),
      b = Math.round(y / WELD),
      c = Math.round(z / WELD);
    let k = (Math.imul(a, 73_856_093) ^ Math.imul(b, 19_349_663) ^ Math.imul(c, 83_492_791)) & mask;
    for (let i = at(table, k); i >= 0; i = at(table, k)) {
      if (
        Math.round(at(xyz, 3 * i) / WELD) === a &&
        Math.round(at(xyz, 3 * i + 1) / WELD) === b &&
        Math.round(at(xyz, 3 * i + 2) / WELD) === c
      ) {
        return i;
      }
      k = (k + 1) & mask;
    }
    table[k] = next;
    xyz[3 * next] = x;
    xyz[3 * next + 1] = y;
    xyz[3 * next + 2] = z;
    return next;
  }
}
