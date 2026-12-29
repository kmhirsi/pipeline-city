// What a price or a campaign should bring: the shop as it goes on now against the shop with the change (`outlook.ts`), each with the market of an hour
// ahead (`ahead.ts`). The laptop and the adviser read the same numbers. ../BUSINESS.md "The forecast" says how true they are.

import * as ahead from './ahead';
import { budgetsOf } from './campaigns';
import { TYPE_IDS } from './clientTypes';
import { CAMPAIGN, PRICE_LEVELS } from './config';
import * as outlook from './outlook';
import type { CampaignPlan, Forecaster, NowSnap, Plan, Told } from './snapTypes';
import type { Shop, Trade } from './trade';
import type { Campaign, ClientType, PerType } from './types';

/** The part of the money that moves which the forecast can be off by: beyond it the sign is right in most hours (`forecast.long.test.ts`). */
const UNSURE = 0.15;

type Works = outlook.Works;
type Runs = Pick<Campaign, 'id' | 'type' | 'power' | 'budget'>;

/** One future of the shop: its campaigns, its market and what it comes to. */
interface Future {
  runs: readonly Runs[];
  weights: PerType;
  standing: ReturnType<typeof ahead.lookAhead>['standing'];
  out: outlook.Outlook;
}

const { total } = outlook;
const costOf = (runs: readonly Runs[]): number => runs.reduce((n, c) => n + c.budget, 0);
const profitOf = ({ out, runs }: Future): number => total(out.income) - costOf(runs);

/** A future as a plan for a type: what it comes to, and what that is worth against the shop as it goes on. */
function planOf(now: Future, then: Future, at: { type: ClientType; isKnown: boolean }): Plan {
  const { done, income, rep, busy, away } = then.out;
  const moved = TYPE_IDS.reduce((n, t) => n + Math.abs(income[t] - now.out.income[t]), 0);
  return {
    jobs: done[at.type],
    others: total(done) - done[at.type],
    cost: costOf(then.runs),
    rep,
    busy,
    away,
    gain: at.isKnown ? profitOf(then) - profitOf(now) : null,
    give: UNSURE * moved,
  };
}

/** Plays the market with these campaigns, and a price that is looked at. */
type See = (runs: readonly Runs[], price?: ahead.Change['price']) => Future;

function seer(b: Trade, shop: Shop, works: Works): See {
  const { s } = b;
  const tell = outlook.tellerOf(s, shop, { works, weights: b.factors.weights });
  return (runs, price) => {
    const { weights, standing } = ahead.lookAhead(s, shop, { campaigns: runs, ...(price && { price }) });
    const out = tell(weights, (t) => (t === price?.type ? price.level : s.types[t].price));
    return { runs, weights, standing, out };
  };
}

const nowSnap = ({ out, runs }: Future, works: Works): NowSnap => ({
  jobs: total(out.done),
  cost: costOf(runs),
  rep: out.rep,
  busy: out.busy,
  machines: works.groups.reduce((n, g) => n + g.machines, 0),
});

/** Everything the screens ask of the future, from the shop as it is now. */
export function forecaster(b: Trade, shop: Shop, works: Works): Forecaster {
  const { s } = b;
  const see = seer(b, shop, works);
  const running: Runs[] = s.campaigns.filter((c) => !c.over);
  const now = see(running);
  const norm = b.norm(shop);
  const budgets = budgetsOf(norm);
  const plan = (type: ClientType, then: Future): Plan => planOf(now, then, { type, isKnown: s.types[type].jobs > 0 });
  const startOf = (type: ClientType, budget: number, replaces: number | null): CampaignPlan => {
    const dollars = budgets[budget] ?? 0;
    const others = running.filter((c) => c.type !== type && c.id !== replaces);
    const mine = { id: -1, type, budget: dollars, power: dollars / norm };
    return { ...plan(type, see([...others, mine])), budget, replaces };
  };
  const told = new Map<ClientType, Told>();
  const tell = (type: ClientType): Told => {
    const own = running.find((c) => c.type === type);
    const { price } = s.types[type];
    const priced = PRICE_LEVELS.map((level) => (level === price ? now : see(running, { type, level })));
    const isFull = own === undefined && running.length >= CAMPAIGN.atOnce;
    const places = isFull ? running.map((c) => c.id) : [null];
    return {
      jobs: now.out.done[type],
      prices: priced.map((f) => plan(type, f)),
      campaigns: places.flatMap((id) => budgets.map((_, i) => startOf(type, i, id))),
      stop: own ? plan(type, see(running.filter((c) => c !== own))) : null,
      weights: priced.map((f) => f.weights),
      premium: (priced.at(-1) ?? now).standing,
    };
  };
  return {
    now: nowSnap(now, works),
    budgets,
    type: (type) => {
      const known = told.get(type) ?? tell(type);
      told.set(type, known);
      return known;
    },
  };
}
