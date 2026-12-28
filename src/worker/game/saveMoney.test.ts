// The v6 -> v7 step: the dollars of a save shrink as the pay of its level did.
import { assert, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import text from './fixtures/save-v6.json?raw';
import { parseSave } from './save';
import type * as saves from './save';
import { isObj } from './saveGuards';

const RAW: unknown = JSON.parse(text);
/** The save of version 6 (level 6, $2,645), with some fields changed, as the game loads it. */
function load(change: Record<string, unknown> = {}): saves.Save {
  assert(isObj(RAW));
  return parseSave(structuredClone({ ...RAW, ...change }));
}

describe('a save from before the real prices', () => {
  it('keeps the money of a new game, and what is above it shrinks with the pay', () => {
    expect(load({ money: 450 }).money).toBe(450);
    expect(load().money).toBe(600);
    expect(load({ money: 100_000 }).money).toBeGreaterThan(5000);
    expect(load({ money: 100_000 }).money).toBeLessThan(7000);
  });

  it('shrinks more at a high level, where the prices fell more', () => {
    const late = load({ money: 1_000_000, level: 18 }).money;
    expect(late).toBeGreaterThan(25_000);
    expect(late).toBeLessThan(35_000);
  });

  it('shrinks the open bill, the contracts, the order and the accounts too, and nothing else', () => {
    const before = parseSave(structuredClone({ ...load(), version: 7 })),
      state = before.business?.state;
    expect(before.bill).toMatchObject({ nextTick: 6460, last: { tick: 5860 } });
    expect(before.bill?.wh).toBeCloseTo(41.0587, 3);
    expect(before.bill?.paid).toBeLessThan(1);
    expect(before.orders?.active).toMatchObject({ count: 6, sent: 4 });
    expect(before.orders?.active?.bonus).toBeLessThan(30);
    expect(before.contracts?.offers.map((o) => o.levelPay < 1.2)).not.toContain(false);
    expect(state?.jobPay).toBeLessThan(8);
    expect(state?.rows.at(-1)).toMatchObject({ done: [1, 1, 0, 0, 0, 0] });
    const { income } = must(state?.rows.at(-1), 'the last minute');
    expect(Math.max(...income)).toBeLessThan(10);
    expect(state?.purchases[0]?.minutes).toBe(13);
  });

  it('leaves a sandbox as it is', () => {
    expect(load({ sandbox: true, money: 5000 })).toMatchObject({ money: 5000, version: 7 });
  });
});
