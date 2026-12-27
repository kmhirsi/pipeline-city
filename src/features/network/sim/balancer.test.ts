// The rules of the load balancer (balancer.ts): who gets the next client, and who is left out.

import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { Balancer, BALANCER, balancerShare } from './balancer';

const group = (): Balancer => {
  const b = new Balancer();
  b.groups = { web: [2, 3, 4] };
  return b;
};
const members = (...open: number[]): { id: number; open: number }[] => open.map((n, i) => ({ id: i + 2, open: n }));

/** What it takes of a processor with 1000 cycles in a tick. */
const at = (open: number, mb: number): number => balancerShare({ open, mb }, 1000);

describe('the load balancer', () => {
  it('gives a client to the machine with the fewest open connections', () => {
    const b = group();
    expect(b.pick('web', members(2, 1, 1))).toBe(3);
    expect(b.pick('web', [])).toBeNull();
  });

  it('or to one after the other, however busy they are', () => {
    const b = group();
    b.how = 'turn';
    const order = Array.from({ length: 4 }, () => {
      const id = must(b.pick('web', members(9, 0, 0)), 'a machine');
      b.last.web = id;
      return id;
    });
    expect(order).toStrictEqual([2, 3, 4, 2]);
    expect(b.pick('web', [{ id: 2, open: 0 }])).toBe(2); // the only one that takes it
  });

  it('leaves a machine out after two bad answers in a row, and takes it back after two good ones', () => {
    const b = group();
    const said = [false, true, false, false, true, false, true, true].map((answers) => b.check(2, answers));
    expect(said).toStrictEqual([false, false, false, true, false, false, false, true]);
    b.check(3, false);
    b.check(3, false);
    expect(b.isOut(3)).toBe(true);
    expect(b.pick('web', members(5, 0, 1))).toBe(4);
  });

  it('costs processor time for each connection and each megabyte, and never all of it', () => {
    expect(at(0, 0)).toBe(0);
    expect(at(8, 0)).toBeCloseTo((8 * BALANCER.connCycles) / 1000);
    expect(at(8, 100)).toBeGreaterThan(at(8, 0));
    expect(at(64, 100_000)).toBe(BALANCER.mostShare);
  });
});
