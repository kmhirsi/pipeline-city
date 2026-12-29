// The state of the business side: plain data (it goes into the save as it is) and how it starts.

import { Prng } from '@/core/sim/prng';
import { eachType, TYPE_IDS } from './clientTypes';
import { REP } from './config';
import type { BusinessState, RivalState, Row, TypeState } from './types';

/** A zero for each type of client, by its place in `TYPE_IDS`. */
const none = (): number[] => TYPE_IDS.map(() => 0);

export const newRow = (): Row => ({
  income: none(),
  power: 0,
  net: 0,
  ads: 0,
  parts: 0,
  busy: 0,
  done: none(),
  lost: none(),
  failed: none(),
});

/** Income less the running costs. Parts are not in it: they are bought once, and have their own list. */
export const profitOf = (r: Row): number => r.income.reduce((n, x) => n + x, 0) - r.power - r.net - r.ads;

const newType = (): TypeState => ({
  rep: REP.start,
  focus: 1,
  price: 'normal',
  pricePull: 1,
  boost: 0,
  demand: 1,
  goal: 1,
  jobs: 0,
  ran: 0,
  paid: 0,
  wait: 0,
});

const newRival = (): RivalState => ({ mul: 1, cuts: 0, adUntil: null });

export const newState = (): BusinessState => ({
  opened: null,
  marketOpened: null,
  types: eachType(newType),
  rivals: eachType(() => ({ tin: newRival(), quick: newRival(), barnaby: newRival(), moth: newRival() })),
  answered: eachType(() => -1),
  news: [],
  campaigns: [],
  nextId: 1,
  rep: 1,
  jobPay: 0,
  norm: 0,
  owed: { net: 0, ads: 0 },
  minute: newRow(),
  rows: [],
  pace: { worked: 0, ran: 0 },
  purchases: [],
});

/** The stream that draws the news: its own, so the clients' arrivals and the machine's randomness do not change. */
export const newBusinessRng = (seed: number): Prng => new Prng((seed ^ 0xb5_1e_55_0d) >>> 0);
