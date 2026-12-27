// The offers of client orders: pure. A pair stands for a time and is made from the game's seed, the time and the level alone, so an offer that nobody takes
// leaves nothing in the save and takes no draw from the clients' stream.

import { Prng } from '@/core/sim/prng';
import { MINUTE } from '../../../business/sim/config';
import { dexEntry, taskLevel } from '../../../jobs/sim/jobdex';
import { CLIENT_NAMES } from '../contracts';
import { atLevel, BATCH_PACE, ORDER, RUSH_LIMITS } from './config';

/** What the client and the player agree on. */
export interface OrderTerms {
  /** The offer it comes from: its time, its level and which of the two it is. */
  id: string;
  /** The kind of job (the almanac's id). */
  kind: string;
  client: string;
  /** Jobs that must count, and the base ticks for them. */
  count: number;
  duration: number;
  /** A rush: a job counts only if it runs in this many ticks. Null for a batch. */
  limit: number | null;
}

export interface OrderOffer extends OrderTerms {
  /** The base tick at which it goes away. */
  until: number;
}

const pick = <T>(rng: Prng, from: readonly T[]): T => {
  const one = from[rng.nextInt(from.length)];
  if (one === undefined) {
    throw new Error('nothing to pick an order from');
  }
  return one;
};

/** A kind of the table that clients of this level order, and its number there. */
function kindAt(
  rng: Prng,
  table: typeof BATCH_PACE,
  { level, not }: { level: number; not?: string },
): [string, number] {
  const open = Object.keys(table).flatMap((kind): [string, number][] => {
    const e = dexEntry(kind);
    const n = atLevel(table, kind, level);
    return kind === not || n === null || !e || taskLevel(e) > level ? [] : [[kind, n]];
  });
  return pick(rng, open);
}

function batch(rng: Prng, level: number): Omit<OrderTerms, 'id' | 'client'> {
  const { minutes, load } = ORDER.batch;
  const [kind, pace] = kindAt(rng, BATCH_PACE, { level });
  const duration = pick(rng, minutes) * MINUTE;
  return { kind, duration, count: Math.round((duration * load) / pace), limit: null };
}

/** A rush of another kind than the batch beside it. */
function rush(rng: Prng, level: number, not: string): Omit<OrderTerms, 'id' | 'client'> {
  const { minutes, jobs } = ORDER.rush;
  const [kind, limit] = kindAt(rng, RUSH_LIMITS, { level, not });
  return { kind, duration: pick(rng, minutes) * MINUTE, count: pick(rng, jobs), limit };
}

/** The two offers that stand at this tick: a batch and a rush. None outside the levels of the orders. */
export function offersAt(seed: number, level: number, tick: number): OrderOffer[] {
  const [first, last] = ORDER.levels;
  if (level < first || level > last) {
    return [];
  }
  const turn = Math.floor(tick / ORDER.every);
  const rng = new Prng((seed ^ Math.imul(turn + 1, 0x9e_37_79_b1) ^ Math.imul(level, 0x85_eb_ca_77)) >>> 0);
  const until = (turn + 1) * ORDER.every;
  const big = batch(rng, level),
    fast = rush(rng, level, big.kind);
  return [
    { ...big, id: `${turn}-${level}-batch`, client: pick(rng, CLIENT_NAMES), until },
    { ...fast, id: `${turn}-${level}-rush`, client: pick(rng, CLIENT_NAMES), until },
  ];
}
