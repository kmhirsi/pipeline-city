import type { Standing } from './market';
import type { ClientType, PerType, PriceLevel, RivalId } from './types';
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
  /** The jobs of this type that the shop delivers a minute, as it goes on now. */
  jobs: number;
  /** What each price would do, in the order of `PRICE_LEVELS`; the one that is set changes nothing. */
  prices: Plan[];
  /** What each budget would do. While the campaigns that can run at once do run: for each of them, by its id in `replaces`, what a new one in its place would do. */
  campaigns: CampaignPlan[];
  /** What the end of the campaign for this type would do; null while none runs. */
  stop: Plan | null;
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

/** The shop with a change, a minute, once the market has settled. */
export interface Plan {
  /** The jobs that it delivers of the type, and of all others. */
  jobs: number;
  others: number;
  /** What all campaigns cost then, and the reputation of the shop. */
  cost: number;
  rep: number;
  /** The part of its time that a machine works, and the part of the requests that find no place. */
  busy: number;
  away: number;
  /** The profit more than now, after all costs, and how far off that can be; null: no job of the type is done yet. */
  gain: number | null;
  give: number;
}

export interface CampaignPlan extends Plan {
  /** The place of its budget in `MarketSnap.budgets`, and the campaign that it takes the place of. */
  budget: number;
  replaces: number | null;
}

/** The shop as it goes on now, by the same sums as a `Plan`. */
export interface NowSnap {
  jobs: number;
  cost: number;
  rep: number;
  busy: number;
  /** The machines that serve clients. */
  machines: number;
}

/** What a campaign really did: means a minute before it and since, of the jobs of its type, the other jobs and the profit. */
export interface ResultSnap {
  minutes: number;
  jobs: [before: number, since: number];
  others: [before: number, since: number];
  profit: [before: number, since: number];
  /** The profit more than before, in all its minutes. */
  total: number;
  /** Too early to tell, too close to chance, or clear. */
  told: 'early' | 'close' | 'clear';
}

export interface CampaignSnap {
  id: number;
  type: ClientType;
  budget: number;
  over: boolean;
  /** Only a campaign from an old save ends by itself. */
  minutesLeft: number | null;
  startedAgo: number;
  spent: number;
  result: ResultSnap | null;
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
  now: NowSnap;
  /** The budgets on offer (dollars a minute). */
  budgets: number[];
  /** Whether the player sees the rivals. */
  rivals: boolean;
}

export interface BusinessSnap {
  accounts: AccountsSnap;
  market: MarketSnap | null;
}

export type Told = Pick<TypeSnap, 'jobs' | 'prices' | 'campaigns' | 'stop'> & {
  weights: PerType[];
  premium: (type: ClientType) => Standing;
};

/** What the screens ask of the forecast. */
export interface Forecaster {
  now: NowSnap;
  budgets: number[];
  /** The parts of `TypeSnap` that look ahead. */
  type: (type: ClientType) => Told;
}
