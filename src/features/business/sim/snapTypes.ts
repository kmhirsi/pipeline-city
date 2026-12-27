import type { ClientType, PriceLevel, RivalId } from './types';
// The shapes of what the laptop shows (`Snapshot.business`). Types only. Money and requests are a minute, times are minutes from now.

export interface TypeSnap {
  id: ClientType;
  /** The level that brings these clients, whether the player has it, and whether they come now (web clients need an internet plan). */
  level: number;
  reached: boolean;
  here: boolean;
  rep: number;
  price: PriceLevel;
  /** The town's requests, the player's, and the player's part of them. */
  town: number;
  requests: number;
  share: number;
  /** How the town's demand moves now: up, down or not. */
  trend: -1 | 0 | 1;
  /** The mean pay of a job at the player's price, and the PC time of one (minutes); null until one is delivered. */
  pay: number | null;
  jobMinutes: number | null;
  /** The part of these requests that the PC can run (0 to 1), and what the others need. */
  can: number;
  missing: string[];
  /** Requests a minute that ended without a delivery, over the last minutes. */
  lost: number;
  /** Jobs of this type a minute that crash on the PC: no pay. */
  failed: number;
  /** The player's requests at each price (in the order of `PRICE_LEVELS`), once the clients know it. */
  atPrice: number[];
  /** What decides whether a premium price holds here (`Standing` in market.ts), as it will be with that price; `part` is as it is now, `soon` as it will be. */
  standing: { known: number; good: number; part: number; soon: number; partAll: number; repAll: number };
  /** The requests a campaign adds at its full effect, for each budget on offer, and the requests of all other types that it costs. */
  adds: number[];
  takes: number[];
  /** Each rival's part of these clients. */
  rivals: { id: RivalId; share: number }[];
}

export interface NewsSnap {
  id: number;
  /** Minutes until it comes true; 0 or less once it has. */
  inMinutes: number;
  type: ClientType;
  text: string;
  up: boolean;
  /** The change of demand (0.3 is 30 % more), or null for a rival's move. */
  change: number | null;
}

export interface CampaignSnap {
  id: number;
  type: ClientType;
  budget: number;
  over: boolean;
  minutesLeft: number;
  startedAgo: number;
  /** The requests a minute it adds now. */
  adds: number;
  spent: number;
  brought: number;
}

export interface PurchaseSnap {
  names: string[];
  price: number;
  minutesAgo: number;
  /** What it adds a minute (null: too early to tell), what it has earned so far, and whether that has paid the price. */
  gain: number | null;
  earned: number;
  paid: boolean;
}

export interface AccountsSnap {
  /** The mean profit a minute of the last minutes, the same an hour ago (null: no history that long), and every minute of the last hour. */
  profit: number | null;
  before: number | null;
  history: number[];
  /** Means a minute over the last minutes: income by type (in the order of `TYPE_IDS`), costs by kind. */
  income: number[];
  costs: { power: number; internet: number; marketing: number };
  /** Spent on parts in the last hour, less what was sold. */
  parts: number;
  /** How much of its time the PC works (0 to 1). */
  busy: number;
  /** Jobs a minute that crash on the PC, of all types: they pay nothing. */
  failed: number;
  purchases: PurchaseSnap[];
}

export interface MarketSnap {
  types: TypeSnap[];
  news: NewsSnap[];
  campaigns: CampaignSnap[];
  /** The budgets on offer (dollars a minute). */
  budgets: number[];
  /** Whether the player sees the rivals. */
  rivals: boolean;
}

export interface BusinessSnap {
  accounts: AccountsSnap;
  market: MarketSnap | null;
}

/** What a campaign should bring (`forecast.ts`). */
export interface Forecast {
  /** A minute: the dollars it costs, the requests it adds at its full effect, and the ones of them the PC can run and has time for. */
  budget: number;
  adds: number;
  served: number;
  /** The requests of the other types that go elsewhere. */
  takes: number;
  /** Requests of this type the PC has time for beside the work that stays (null: not measured yet). */
  room: number | null;
  /** In all: its cost, and the pay of the served ones less the pay that goes elsewhere (null without a known pay). */
  cost: number;
  income: number | null;
  verdict: 'cannot' | 'unknown' | 'full' | 'part' | 'fits';
}

/** Which of the budgets and which of the lengths the marketing screen has chosen. */
export interface CampaignPick {
  budget: number;
  length: number;
}
