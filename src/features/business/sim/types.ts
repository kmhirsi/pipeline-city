// The types of the business side. The state is plain data: it goes into the save as it is.

import type { ClientType } from '../../network/sim/ports';

/** The types of client are the ones of the router's port table: one list for both. */
export type { ClientType } from '../../network/sim/ports';
export type RivalId = 'tin' | 'quick' | 'barnaby' | 'moth';
export type PriceLevel = 'cheap' | 'normal' | 'premium';

/** One value for each type: the weights of the job mix, or what follows from them. */
export type PerType = Record<ClientType, number>;

/** What part of a type's requests the PC can run, and what the rest needs. */
export interface Ability {
  /** 0 to 1. */
  can: number;
  missing: string[];
}

export interface Order {
  type: ClientType;
  /** Which of the budgets. */
  budget: number;
  /** The campaign (by its id) that stops for it. */
  replaces?: number;
}

/** What a command answers. */
export type Answer = { ok: true } | { ok: false; reason: string };

/** What the business knows of one type of client. */
export interface TypeState {
  /** The player's reputation with these clients, 0 to 100. */
  rep: number;
  /** What the shop is known for: the type's part in its requests, in times the usual part (as odds). It follows the market slowly. */
  focus: number;
  price: PriceLevel;
  /** The pull of the price as the clients know it: it follows `price` slowly. */
  pricePull: number;
  /** What the campaigns add to the pull now. */
  boost: number;
  /** The town's demand against its normal one, and where it goes. */
  demand: number;
  goal: number;
  /** The jobs of the type that these means come from, and the means (0 until one is delivered): the time that a job runs and what it pays at a normal price, both
   * against the almanac's (`usual` in `works.ts`), and the ticks that its client waits, as the shop's reputation counts them. */
  jobs: number;
  ran: number;
  paid: number;
  wait: number;
}

/** A rival's moves in one type: its pull against its normal one (`mul` follows `goal`), its price cuts, the end of its campaign. */
export interface RivalState {
  mul: number;
  cuts: number;
  adUntil: number | null;
}

export interface NewsItem {
  id: number;
  /** The base tick it comes true. */
  at: number;
  type: ClientType;
  text: string;
  up: boolean;
  /** A change of demand multiplies the type's goal; a rival's move says who and what. */
  mul?: number;
  move?: { rival: RivalId; kind: 'cut' | 'ad' | 'raise' };
  done?: boolean;
}

export interface Campaign {
  id: number;
  type: ClientType;
  /** Dollars a minute, and the same against what a normal shop of the level earned at the start (it sets the effect). */
  budget: number;
  power: number;
  start: number;
  /** The base tick it ended; null while it runs. One from an old save can have an end ahead. */
  end: number | null;
  over: boolean;
  spent: number;
  /** The shop in the minutes before it, and in the ones since; `before` is null when there were too few of them. */
  before: Measure | null;
  since: Measure;
}

/** Some minutes of the shop, summed up: the jobs of a type and of the others, the profit and its squares, and the pay factor of the level then. */
export interface Measure {
  minutes: number;
  jobs: number;
  others: number;
  profit: number;
  squares: number;
  pay: number;
}

/** One finished minute: the income by type (in the order of `TYPE_IDS`), the running costs, what parts cost, the PC's busy share, the jobs. */
export interface Row {
  income: number[];
  power: number;
  net: number;
  ads: number;
  parts: number;
  busy: number;
  done: number[];
  lost: number[];
  /** The ones the PC took and the OS killed: they pay nothing. */
  failed: number[];
}

/** Parts bought together, and what they changed. */
export interface Purchase {
  tick: number;
  names: string[];
  price: number;
  /** The profit a minute before it, at the pay of the level then; null when there was no history yet. */
  before: number | null;
  payThen: number;
  /** The profit since: its sum and its minutes, until the next purchase. */
  sum: number;
  minutes: number;
  earned: number;
  paid: boolean;
}

export interface BusinessState {
  /** The base tick the accounts opened and the one the market opened; null before. */
  opened: number | null;
  marketOpened: number | null;
  types: Record<ClientType, TypeState>;
  rivals: Record<ClientType, Record<RivalId, RivalState>>;
  /** The last answer of any rival in a type (base tick). */
  answered: Record<ClientType, number>;
  news: NewsItem[];
  campaigns: Campaign[];
  nextId: number;
  /** The reputation of the whole shop (`Game.reputation`), smoothed. */
  rep: number;
  /** The mean pay of a job at a normal price; 0 until one is delivered. */
  jobPay: number;
  /** What a shop of this size earns a minute when it serves everyone, held still between steps (`Trade.norm`); 0 before the market opens. */
  norm: number;
  /** Dollars of fees and campaigns not yet taken (a part of a dollar). */
  owed: { net: number; ads: number };
  /** The minute under way, and the finished ones. */
  minute: Row;
  rows: Row[];
  /** Ticks that machines worked, and ticks that the delivered jobs ran, both fading: jobs that run side by side share the time of a machine. */
  pace: { worked: number; ran: number };
  purchases: Purchase[];
}

/** The optional `business` field of a save: the state, and the place in the news' stream. */
export interface SavedBusiness {
  state: BusinessState;
  rng: number;
}
