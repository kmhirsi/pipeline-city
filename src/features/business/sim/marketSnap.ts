// The market and the campaigns as the laptop shows them: the part of `businessSnap.ts` that looks ahead.

import type { Trade, Shop } from './trade';
import { RIVAL_IDS, SHOWN_TYPES, TYPE_IDS, typeLevel } from './clientTypes';
import { MINUTE, PRICES, UNLOCK } from './config';
import { forecaster } from './forecast';
import { lastMean } from './ledger';
import * as market from './market';
import * as outlook from './outlook';
import { campaignSnap } from './result';
import type { Forecaster, MarketSnap, NewsSnap, TypeSnap } from './snapTypes';
import type { ClientType } from './types';

/** A type's requests a minute without the market, at the shop's smoothed reputation. */
function baseRequests(b: Trade, shop: Shop, type: ClientType): number {
  const all = outlook.total(shop.mix);
  return all > 0 ? (shop.flow * b.s.rep * shop.mix[type]) / all : 0;
}

function trendOf(goal: number, demand: number): TypeSnap['trend'] {
  if (Math.abs(goal / demand - 1) < 0.02) {
    return 0;
  }
  return goal > demand ? 1 : -1;
}

interface Known {
  shop: Shop;
  works: outlook.Works;
  sees: Forecaster;
}

function typeSnap(b: Trade, { shop, works, sees }: Known, type: ClientType): TypeSnap {
  const { s } = b;
  const { ability } = works;
  const t = s.types[type];
  const at = TYPE_IDS.indexOf(type);
  const pull = market.pulls(s, shop.mix)[type];
  const rivals = market.rivalsNow(s, type);
  const share = market.shareOf(s.rep, pull, rivals);
  const requests = baseRequests(b, shop, type) * market.weightOf({ rep: s.rep, pull, rivals, demand: t.demand });
  const { weights, premium, ...plans } = sees.type(type);
  const standing = premium(type);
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
    pay: t.jobs > 0 ? outlook.paysOf(s, works)[type] * PRICES[t.price].pay : null,
    jobMinutes: t.jobs > 0 ? outlook.minutesOf(s, works)[type] : null,
    can: ability[type].can,
    missing: ability[type].missing,
    lost: lastMean(s.rows, (r) => r.lost[at] ?? 0),
    failed: lastMean(s.rows, (r) => r.failed[at] ?? 0),
    atPrice: weights.map((w) => baseRequests(b, shop, type) * w[type]),
    standing: { ...standing, part, soon: standing.part },
    ...plans,
    rivals:
      shop.open >= UNLOCK.rivals
        ? RIVAL_IDS.map((id) => ({ id, share: ((1 - share) * market.rivalNow(s, type, id)) / rivals }))
        : [],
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

/** The forecast, not older than a minute. */
function seen(b: Trade, shop: Shop, works: outlook.Works): Forecaster {
  if (!b.sees || shop.tick - b.sees.tick >= MINUTE) {
    b.sees = { tick: shop.tick, told: forecaster(b, shop, works) };
  }
  return b.sees.told;
}

export function marketSnap(b: Trade, shop: Shop, works: outlook.Works): MarketSnap {
  const { s } = b;
  const sees = seen(b, shop, works);
  return {
    types: SHOWN_TYPES.map((t) => typeSnap(b, { shop, works, sees }, t)),
    news: s.news.toSorted((a, z) => a.at - z.at).map((n) => newsSnap(n, shop.tick)),
    campaigns: s.campaigns.map((c) => campaignSnap(c, shop.tick)),
    now: sees.now,
    budgets: sees.budgets,
    rivals: shop.open >= UNLOCK.rivals,
  };
}
