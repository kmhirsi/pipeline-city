import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { LEDGER, MINUTE } from './config';
import { addPurchase, closeMinute, gainOf, meanProfit } from './ledger';
import { newRow, profitOf, newState } from './state';
import type { BusinessState } from './types';

/** Closes minutes that each earn `income` dollars. */
function earn(s: BusinessState, income: number, minutes: number): void {
  for (let i = 0; i < minutes; i++) {
    s.minute.income[0] = income;
    closeMinute(s, 1);
  }
}

describe('the accounts', () => {
  it('the profit is income less the running costs, without the parts', () => {
    expect(profitOf({ ...newRow(), income: [10, 5, 0, 0, 0], power: 1, net: 2, ads: 3, parts: 500 })).toBe(9);
    expect(meanProfit([], 5)).toBeNull();
  });

  it('an hour of minutes is kept', () => {
    const s = newState();
    earn(s, 10, LEDGER.rows + 20);
    expect(s.rows).toHaveLength(LEDGER.rows);
  });

  it('a part pays for itself by the profit that came after it', () => {
    const s = newState();
    earn(s, 100, 20);
    addPurchase(s, { name: 'CPU', price: 300 }, { tick: 1200, levelPay: 1 });
    earn(s, 130, LEDGER.measure - 1);
    const p = must(s.purchases[0], 'purchase');
    expect(gainOf(p, 1)).toBeNull();
    earn(s, 130, 1);
    expect(gainOf(p, 1)).toBeCloseTo(30, 9);
    expect(p.earned).toBeCloseTo(30 * LEDGER.measure, 9);
    expect(p.paid).toBe(false);
    earn(s, 130, 5);
    expect(p.paid).toBe(true);
    earn(s, 0, 30);
    expect(p.paid).toBe(true);
  });

  it('what a higher level pays is not credited to the part', () => {
    const s = newState();
    earn(s, 100, 10);
    addPurchase(s, { name: 'CPU', price: 300 }, { tick: 600, levelPay: 1 });
    earn(s, 120, 10);
    const p = must(s.purchases[0], 'purchase');
    expect(gainOf(p, 1.2)).toBeCloseTo(0, 9);
  });

  it('parts bought within minutes are one purchase, and the older one stops being measured', () => {
    const s = newState();
    earn(s, 100, 10);
    addPurchase(s, { name: 'CPU', price: 300 }, { tick: 600, levelPay: 1 });
    addPurchase(s, { name: 'Cooler', price: 60 }, { tick: 700, levelPay: 1 });
    expect(s.purchases).toHaveLength(1);
    expect(s.purchases[0]).toMatchObject({ names: ['CPU', 'Cooler'], price: 360 });
    earn(s, 110, 10);
    addPurchase(s, { name: 'RAM', price: 50 }, { tick: 600 + 20 * MINUTE, levelPay: 1 });
    earn(s, 200, 2);
    expect(s.purchases[0]?.minutes).toBe(10);
    expect(s.purchases[0]?.earned).toBeCloseTo(120, 9);
  });
});
