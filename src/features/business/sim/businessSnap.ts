// What the laptop shows: the part of the snapshot that the business makes. Plain numbers; the words are the screens' work.

import type { Game } from '@/worker/game/game';
import { abilities, capsLinked } from './ability';
import type { Trade, Shop } from './trade';
import { budgetsOf } from './campaigns';
import { eachType, RIVAL_IDS, SHOWN_TYPES, TYPE_IDS, typeLevel } from './clientTypes';
import { LEDGER, MINUTE, PRICE_LEVELS, PRICES, UNLOCK } from './config';
import { gainOf, meanProfit, profitOf } from './ledger';
import * as market from './market';
import type {
  AccountsSnap,
  BusinessSnap,
  CampaignSnap,
  MarketSnap,
  NewsSnap,
  PurchaseSnap,
  TypeSnap,
} from './snapTypes';
import type { Ability, ClientType, PriceLevel, Row } from './types';

const total = (xs: readonly number[]): number => xs.reduce((n, x) => n + x, 0);

/** The mean of a number over the last minutes of the accounts. */
function mean(rows: readonly Row[], of: (r: Row) => number): number {
  const last = rows.slice(-LEDGER.now);
  return last.length === 0 ? 0 : total(last.map((r) => of(r))) / last.length;
}

/** A type's requests a minute without the market, at the shop's smoothed reputation. */
function baseRequests(b: Trade, shop: Shop, type: ClientType): number {
  const all = total(TYPE_IDS.map((t) => shop.mix[t]));
  return all > 0 ? (shop.flow * b.s.rep * shop.mix[type]) / all : 0;
}

/** How many times its base a type sends with a boost of `boost`. */
function weightAt(b: Trade, shop: Shop, at: { type: ClientType; boost: number }): number {
  const { s } = b;
  const { type, boost } = at;
  const pull = (market.pulls(s, shop.mix)[type] / (1 + s.types[type].boost)) * (1 + boost);
  return market.weightOf({ rep: s.rep, pull, rivals: market.rivalsNow(s, type), demand: s.types[type].demand });
}

/** The requests that each budget adds, over none at all, once its effect has built up, and the requests of the other types that it costs. */
function campaignEffects(b: Trade, shop: Shop, type: ClientType): { adds: number[]; takes: number[] } {
  const others = b.s.campaigns.filter((c) => !c.over && c.type !== type).length;
  const norm = b.norm(shop);
  const { price } = b.s.types[type];
  const base = eachType((t) => baseRequests(b, shop, t));
  const with0 = market.lookAhead(b.s, shop.mix, { type, price, boost: 0 }).weights;
  const change = budgetsOf(norm).map((dollars) => {
    const boost = market.boostOf(dollars / norm, others + 1);
    const { weights } = market.lookAhead(b.s, shop.mix, { type, price, boost });
    return eachType((t) => base[t] * (weights[t] - with0[t]));
  });
  return {
    adds: change.map((c) => c[type]),
    takes: change.map((c) => -total(TYPE_IDS.filter((t) => t !== type).map((t) => c[t]))),
  };
}

function trendOf(goal: number, demand: number): TypeSnap['trend'] {
  if (Math.abs(goal / demand - 1) < 0.02) {
    return 0;
  }
  return goal > demand ? 1 : -1;
}

function typeSnap(b: Trade, at: { shop: Shop; ability: Record<ClientType, Ability> }, type: ClientType): TypeSnap {
  const { s } = b;
  const { shop, ability } = at;
  const t = s.types[type];
  const pull = market.pulls(s, shop.mix)[type];
  const rivals = market.rivalsNow(s, type);
  const share = market.shareOf(s.rep, pull, rivals);
  const requests = baseRequests(b, shop, type) * weightAt(b, shop, { type, boost: t.boost });
  const boost = market.boostGoal(s, type);
  const at0 = (price: PriceLevel): ReturnType<typeof market.lookAhead> =>
    market.lookAhead(s, shop.mix, { type, price, boost });
  const priced = { cheap: at0('cheap'), normal: at0('normal'), premium: at0('premium') };
  const { part } = market.standingOf(s, shop.mix, { type, focus: t.focus });
  return {
    id: type,
    level: typeLevel(type),
    reached: typeLevel(type) <= shop.level,
    here: shop.mix[type] > 0,
    rep: t.rep,
    price: t.price,
    town: requests / share,
    requests,
    share,
    trend: trendOf(t.goal, t.demand),
    pay: t.jobPay > 0 ? t.jobPay * PRICES[t.price].pay : null,
    jobMinutes: t.jobTicks > 0 ? t.jobTicks / MINUTE : null,
    can: ability[type].can,
    missing: ability[type].missing,
    lost: mean(s.rows, (r) => r.lost[TYPE_IDS.indexOf(type)] ?? 0),
    failed: mean(s.rows, (r) => r.failed[TYPE_IDS.indexOf(type)] ?? 0),
    atPrice: PRICE_LEVELS.map((p) => baseRequests(b, shop, type) * priced[p].weights[type]),
    standing: { ...priced.premium.standing, part, soon: priced.premium.standing.part },
    ...campaignEffects(b, shop, type),
    rivals:
      shop.open >= UNLOCK.rivals
        ? RIVAL_IDS.map((id) => ({ id, share: ((1 - share) * market.rivalNow(s, type, id)) / rivals }))
        : [],
  };
}

function campaignSnap(b: Trade, shop: Shop, c: Trade['s']['campaigns'][number]): CampaignSnap {
  const { boost } = b.s.types[c.type];
  const extra = weightAt(b, shop, { type: c.type, boost }) - weightAt(b, shop, { type: c.type, boost: 0 });
  return {
    id: c.id,
    type: c.type,
    budget: c.budget,
    over: c.over,
    minutesLeft: c.over ? 0 : Math.max(0, (c.end - shop.tick) / MINUTE),
    startedAgo: (shop.tick - c.start) / MINUTE,
    adds: baseRequests(b, shop, c.type) * extra,
    spent: c.spent,
    brought: c.brought,
  };
}

const newsSnap = (n: Trade['s']['news'][number], tick: number): NewsSnap => ({
  id: n.id,
  inMinutes: (n.at - tick) / MINUTE,
  type: n.type,
  text: n.text,
  up: n.up,
  change: n.mul === undefined ? null : n.mul - 1,
});

function marketSnap(b: Trade, shop: Shop, ability: Record<ClientType, Ability>): MarketSnap {
  const { s } = b;
  return {
    types: SHOWN_TYPES.map((t) => typeSnap(b, { shop, ability }, t)),
    news: s.news.toSorted((a, z) => a.at - z.at).map((n) => newsSnap(n, shop.tick)),
    campaigns: s.campaigns.map((c) => campaignSnap(b, shop, c)),
    budgets: budgetsOf(b.norm(shop)),
    rivals: shop.open >= UNLOCK.rivals,
  };
}

function purchaseSnaps(b: Trade, shop: Shop): PurchaseSnap[] {
  return b.s.purchases.toReversed().map((p) => ({
    names: [...p.names],
    price: p.price,
    minutesAgo: (shop.tick - p.tick) / MINUTE,
    gain: gainOf(p, shop.levelPay),
    earned: p.earned,
    paid: p.paid,
  }));
}

function accountsSnap(b: Trade, shop: Shop): AccountsSnap {
  const { rows } = b.s;
  return {
    profit: meanProfit(rows, LEDGER.now),
    before: rows.length < LEDGER.rows ? null : meanProfit(rows.slice(0, LEDGER.now), LEDGER.now),
    history: rows.map((r) => profitOf(r)),
    income: TYPE_IDS.map((_, i) => mean(rows, (r) => r.income[i] ?? 0)),
    costs: {
      power: mean(rows, (r) => r.power),
      internet: mean(rows, (r) => r.net),
      marketing: mean(rows, (r) => r.ads),
    },
    parts: total(rows.map((r) => r.parts)) + b.s.minute.parts,
    busy: mean(rows, (r) => r.busy),
    failed: mean(rows, (r) => total(r.failed)),
    purchases: purchaseSnaps(b, shop),
  };
}

/** The laptop's numbers, or null while none of its screens is open. Made again at each step of the business and after a command. */
export function businessSnap(this: Game): BusinessSnap | null {
  const { trade } = this;
  trade.shop ??= this.shopNow();
  const { shop } = trade;
  if (shop.open < UNLOCK.accounts) {
    return null;
  }
  trade.view ??= {
    accounts: accountsSnap(trade, shop),
    market:
      shop.open >= UNLOCK.marketing
        ? marketSnap(
            trade,
            shop,
            abilities(this.arrivalMix(), this.level, (cls) => this.biz.serversFor(cls).map((g) => capsLinked(g))),
          )
        : null,
  };
  return trade.view;
}
