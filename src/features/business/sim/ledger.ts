// The accounts: one row a minute, the profit now, and whether the last parts bought have paid for themselves. See ../BUSINESS.md "The accounts".

import { LEDGER, MINUTE } from './config';
import { measureCampaigns } from './result';
import { newRow, profitOf } from './state';
import type { BusinessState, Purchase, Row } from './types';

const sum = (xs: readonly number[]): number => xs.reduce((n, x) => n + x, 0);

/** The mean profit a minute over the last `minutes` rows, or null with none. */
export function meanProfit(rows: readonly Row[], minutes: number): number | null {
  const last = rows.slice(-minutes);
  return last.length === 0 ? null : sum(last.map((r) => profitOf(r))) / last.length;
}

/** The mean income a minute over all the rows that are kept. */
export const meanIncome = (rows: readonly Row[]): number =>
  sum(rows.map((r) => sum(r.income))) / Math.max(1, rows.length);

/** What a purchase adds a minute: the mean profit since, less the profit before it at today's pay. Null while it is too early to tell. */
export function gainOf(p: Purchase, levelPay: number): number | null {
  if (p.before === null || p.minutes < LEDGER.measure) {
    return null;
  }
  return p.sum / p.minutes - p.before * (levelPay / p.payThen);
}

/** The finished minute goes into the last purchase's measure. That one has earned its gain in all its minutes; the older ones go on at the gain they ended with. */
function measure(s: BusinessState, profit: number, levelPay: number): void {
  const last = s.purchases.at(-1);
  if (last) {
    last.sum += profit;
    last.minutes++;
  }
  for (const p of s.purchases) {
    const gain = Math.max(0, gainOf(p, levelPay) ?? 0);
    p.earned = p === last ? gain * p.minutes : p.earned + gain;
    p.paid ||= p.minutes >= LEDGER.measure && p.earned >= p.price;
  }
}

/** Closes the minute under way. */
export function closeMinute(s: BusinessState, levelPay: number): void {
  const row = s.minute;
  measure(s, profitOf(row), levelPay);
  measureCampaigns(s.campaigns, row, levelPay);
  s.rows.push(row);
  if (s.rows.length > LEDGER.rows) {
    s.rows.splice(0, s.rows.length - LEDGER.rows);
  }
  s.minute = newRow();
}

/** A part was bought: a new purchase, or one more part of the last one when it is only minutes old. */
export function addPurchase(
  s: BusinessState,
  part: { name: string; price: number },
  now: { tick: number; levelPay: number },
): void {
  s.minute.parts += part.price;
  const last = s.purchases.at(-1);
  if (last && now.tick < last.tick + LEDGER.together * MINUTE) {
    last.names.push(part.name);
    last.price += part.price;
    last.paid = false;
    return;
  }
  s.purchases.push({
    tick: now.tick,
    names: [part.name],
    price: part.price,
    before: meanProfit(s.rows, LEDGER.now),
    payThen: now.levelPay,
    sum: 0,
    minutes: 0,
    earned: 0,
    paid: false,
  });
  s.purchases = s.purchases.slice(-LEDGER.parts);
}

/** The mean of a number over the last minutes of the accounts. */
export function lastMean(rows: readonly Row[], of: (r: Row) => number): number {
  const last = rows.slice(-LEDGER.now);
  return last.length === 0 ? 0 : sum(last.map((r) => of(r))) / last.length;
}
