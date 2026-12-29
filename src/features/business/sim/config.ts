// Every number of the business side: the market, the campaigns, the rivals and the accounts. See ../BUSINESS.md for what each one does.
// Time is in game minutes (60 base ticks), the only unit the laptop shows.

import type { PriceLevel } from './types';

/** Base ticks in a game minute. */
export const MINUTE = 60;
/** The market moves on every so many base ticks. */
export const STEP_TICKS = 10;

/** The level that opens each screen (the sandbox has all of them). */
export const UNLOCK = { accounts: 4, marketing: 5, rivals: 6, servers: 14 } as const;

export const PRICES = {
  cheap: { pay: 0.85, pull: 1.35 },
  normal: { pay: 1, pull: 1 },
  /** The pull with clients who do not know the shop for this work: `KNOWN.pull` with the ones who do. */
  premium: { pay: 1.45, pull: 0.2 },
} as const;
export const PRICE_LEVELS: readonly PriceLevel[] = ['cheap', 'normal', 'premium'];

/** Who pays a premium: clients of a type that the shop is known for. That takes more of this work than a usual shop does, done well. */
export const KNOWN = {
  /** What a premium price pulls when they all accept it. */
  pull: 0.95,
  /** The type's part in the shop's work, in times the usual one (as odds), at which clients start to know, and at which they all do. */
  focus: [1.6, 2.8],
  /** The reputation with the type at which they start to accept, and at which they all do. Strong rivals ask for more. */
  rep: [40, 60],
  /** Minutes in which the town learns what a shop does. */
  tau: 15,
} as const;

/** What the rest of the balance may rely on, whatever the player does: the arrivals as a whole, one type's weight, the pay of a job. */
export const BOUNDS = {
  demand: [0.2, 1.6],
  weight: [0.15, 4],
  pay: [PRICES.cheap.pay, PRICES.premium.pay],
} as const;

export const MARKET = {
  /** The pull of all rivals of a type together, against the player's pull of 1 (a normal price, no campaign, an even reputation). */
  rivals: 5,
  /** Minutes the smoothed reputation, a new price and a change of demand take to land (about two thirds of the way). */
  repTau: 5,
  priceTau: 6,
  demandTau: 4,
  /** The bounds of a type's demand, against its normal one. */
  demand: [0.6, 1.6],
} as const;

/** The reputation in one type of work, 0 to 100. */
export const REP = {
  start: 50,
  min: 5,
  max: 100,
  /** Weight of one job in it, and what each end of a job moves it towards. */
  step: { done: 0.06, expired: 0.09, failed: 0.09, declined: 0.04, full: 0.06 },
  goal: { fast: 95, justInTime: 60, late: 20, expired: 0, failed: 0, declined: 25, full: 10 },
  /** Minutes in which clients forget: it drifts back to the start. */
  forget: 150,
  /** How far a type's reputation counts against the mean of all types, and the power that softens it: at 1 a PC that lets one type expire gets much more of the work it can do. */
  apart: [0.2, 1.8],
  power: 0.3,
} as const;

export const CAMPAIGN = {
  /** The most a campaign adds to the pull, and the budget (as a share of what a normal shop of this level earns) that gives two thirds of it. */
  most: 6,
  scale: 0.025,
  /** What that pull takes from the pull in every other type, for each part of the usual work that the type is. */
  besides: 1,
  /** The budgets on offer, as shares of the same income. */
  budgets: [0.015, 0.03, 0.06],
  /** Minutes the effect takes to build, and to fade once the campaign is over. */
  build: 4,
  fade: 8,
  /** Two at once share the audience: each does this much of what it does alone. */
  atOnce: 2,
  shared: 0.8,
  /** The minutes before a campaign that its result is held against, the fewest of them that tell something, and the minutes that it needs before it is judged. */
  before: 30,
  least: 5,
  judge: 15,
} as const;

/** Campaigns are priced on what the shop would earn if it served everyone, but on at most `over` times what it did earn, once it has `minutes` of accounts. */
export const NORM = { minutes: 15, over: 1.5 } as const;

export const NEWS = {
  /** Minutes from the opening to the first change of demand, then between two (drawn from the range). */
  first: 12,
  gap: [16, 30],
  /** The changes known ahead. */
  ahead: 2,
  /** Changes on offer, up and down. */
  up: [1.2, 1.25, 1.3, 1.35, 1.4],
  down: [0.7, 0.75, 0.8, 0.85],
  /** Minutes a change that has landed stays in the news. */
  kept: 10,
} as const;

export const RIVAL = {
  /** A rival answers when the player has taken this share of its clients, at most once in `rest` minutes for a type. */
  loss: 0.12,
  rest: 25,
  /** Minutes from its news to its move. */
  notice: 6,
  /** What a price cut and a campaign do to its pull, how long the campaign runs, and the most its pull can be. */
  cut: 1.12,
  ad: 1.25,
  adMinutes: 30,
  most: 1.6,
  /** It takes a cut back when the player has taken less than this. */
  calm: 0.04,
} as const;

/** The internet plan's price a minute, by its tier (none without a plan). */
export const INTERNET_FEE: readonly number[] = [0, 0.1, 0.25, 0.5, 1, 2];

export const LEDGER = {
  /** Minutes of history, and the last minutes that make "now". */
  rows: 60,
  now: 10,
  /** Parts bought within this many minutes count as one purchase, and the entries kept. */
  together: 10,
  parts: 4,
  /** Minutes a purchase needs before its gain is told. */
  measure: 5,
} as const;
