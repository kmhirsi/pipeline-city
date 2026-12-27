// The state of the business side: plain data (it goes into the save as it is) and how it starts.

import { Prng } from '@/core/sim/prng';
import { eachType } from './clientTypes';
import { REP } from './config';
import type { BusinessState, RivalState, Row, TypeState } from './types';

export const newRow = (): Row => ({
  income: [0, 0, 0, 0, 0],
  power: 0,
  net: 0,
  ads: 0,
  parts: 0,
  busy: 0,
  done: [0, 0, 0, 0, 0],
  lost: [0, 0, 0, 0, 0],
  failed: [0, 0, 0, 0, 0],
});

const newType = (): TypeState => ({
  rep: REP.start,
  price: 'normal',
  pricePull: 1,
  boost: 0,
  demand: 1,
  goal: 1,
  jobTicks: 0,
  jobPay: 0,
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
  busyRun: 0,
  purchases: [],
});

/** The stream that draws the news: its own, so the clients' arrivals and the machine's randomness do not change. */
export const newBusinessRng = (seed: number): Prng => new Prng((seed ^ 0xb5_1e_55_0d) >>> 0);
