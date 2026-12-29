// The market as the laptop's screens get it, for their tests (not a test file).

import type { CampaignPlan, CampaignSnap, MarketSnap, TypeSnap } from '../sim/snapTypes';

export const plan = (over: Partial<CampaignPlan> = {}): CampaignPlan => ({
  budget: 1,
  replaces: null,
  jobs: 1.4,
  others: 0.9,
  cost: 10,
  rep: 1,
  busy: 0.7,
  away: 0,
  gain: 20,
  give: 5,
  ...over,
});

export const type = (over: Partial<TypeSnap> = {}): TypeSnap => ({
  id: 'data',
  level: 2,
  reached: true,
  here: true,
  rep: 50,
  price: 'normal',
  town: 4,
  requests: 1,
  share: 0.25,
  trend: 0,
  pay: 100,
  jobMinutes: 0.5,
  can: 1,
  missing: [],
  lost: 0,
  failed: 0,
  atPrice: [1.3, 1, 0.8],
  standing: { known: 0, good: 1, part: 0.12, soon: 0.12, partAll: 0.34, repAll: 62 },
  jobs: 1,
  prices: [plan(), plan({ gain: 0, give: 0 }), plan({ gain: -20 })],
  campaigns: [0, 1, 2].map((budget) => plan({ budget })),
  stop: null,
  rivals: [],
  ...over,
});

export const campaign = (over: Partial<CampaignSnap> = {}): CampaignSnap => ({
  id: 1,
  type: 'data',
  budget: 10,
  over: false,
  minutesLeft: null,
  startedAgo: 20,
  spent: 200,
  result: null,
  ...over,
});

export const market = (types: TypeSnap[], campaigns: CampaignSnap[] = []): MarketSnap => ({
  types,
  news: [],
  campaigns,
  budgets: [5, 10, 20],
  now: { jobs: 2.5, cost: 0, rep: 1.2, busy: 0.6, machines: 1 },
  rivals: false,
});
