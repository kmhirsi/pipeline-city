// The v6 -> v7 step of a save: the prices and the pay became real dollars (src/worker/SAVE.md "Migration 6 to 7"). The money of the player and every amount that
// the game keeps shrink as the pay of his level did, so a save does not come with the money of thirty rooms.

import { CAMPAIGN_START_MONEY, cents, ECONOMY } from '../../features/economy/sim/economy';
import { levelFor, levelPayMul } from '../../features/economy/sim/levels';
import { isObj } from './saveGuards';
import type { SaveV6, SaveV7 } from './saveTypes';

/** The pay before: dollars for each tick of a job's time, and what it grew by each level, up to the last that raised it. */
const OLD = { payPerTick: 2.5, growth: 1.11, last: 14 } as const;

/** The parts of a save that keep dollars beside `money`. The save is not checked yet: what is not there, or not a number, stays as it is. */
const BLOCKS = ['lastCompleted', 'jobLog', 'bill', 'contracts', 'orders', 'business'] as const;

/** The fields in them that hold dollars (or dollars a tick, or a minute). */
const DOLLARS = new Set(
  'payout unpaid paid amount bonus rate owed earned fees jobPay norm budget spent brought income net ads parts price before sum'.split(
    ' ',
  ),
);
/** The fields that hold the pay factor of a level. */
const FACTORS = new Set(['levelPay', 'payThen']);

interface Shrink {
  dollars: number;
  factor: number;
}

/** Every number in `x`, times `f`. */
function times(x: unknown, f: number): unknown {
  if (typeof x === 'number') {
    return x * f;
  }
  if (Array.isArray(x)) {
    return x.map((v) => times(v, f));
  }
  return isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, times(v, f)])) : x;
}

/** The same thing with its dollars in the new money. (`power` is dollars in a minute of the accounts, beside `ads`; in a campaign it is a share.) */
function shrunk(x: unknown, by: Shrink): unknown {
  if (Array.isArray(x)) {
    return x.map((v) => shrunk(v, by));
  }
  if (!isObj(x)) {
    return x;
  }
  const one = (k: string, v: unknown): unknown => {
    if (DOLLARS.has(k) || (k === 'power' && 'ads' in x)) {
      return times(v, by.dollars);
    }
    return FACTORS.has(k) ? times(v, by.factor) : shrunk(v, by);
  };
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, one(k, v)]));
}

/** How the pay changed at the level of this save. */
function shrinkOf(s: SaveV6): Shrink {
  const base = s.clientBase ?? s.completed * 1.1,
    level = Math.max(levelFor(base), s.level ?? 1),
    factor = levelPayMul(level) / OLD.growth ** (Math.min(level, OLD.last) - 1);
  return { factor, dollars: (factor * ECONOMY.payPerTick) / OLD.payPerTick };
}

/** The first parts cost what they did, so nobody gets under what a new game starts with, if he had it. */
const cashOf = (old: number, by: Shrink): number =>
  old <= CAMPAIGN_START_MONEY ? old : Math.max(CAMPAIGN_START_MONEY, cents(old * by.dollars));

export function inRealDollars(s: SaveV6): SaveV7 {
  if (s.sandbox === true) {
    return { ...s, version: 7 };
  }
  const by = shrinkOf(s),
    blocks = BLOCKS.filter((k) => k in s).map((k): [string, unknown] => [k, shrunk(s[k], by)]);
  return { ...s, ...Object.fromEntries<unknown>(blocks), money: cashOf(s.money, by), version: 7 };
}
