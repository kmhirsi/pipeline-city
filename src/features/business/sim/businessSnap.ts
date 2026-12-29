// What the laptop shows: the part of the snapshot that the business makes. Plain numbers; the words are the screens' work.

import type { Game } from '@/worker/game/game';
import type { Trade, Shop } from './trade';
import { TYPE_IDS } from './clientTypes';
import { LEDGER, MINUTE, UNLOCK } from './config';
import { gainOf, lastMean, meanProfit } from './ledger';
import { marketSnap } from './marketSnap';
import type { AccountsSnap, BusinessSnap, PurchaseSnap } from './snapTypes';
import { profitOf } from './state';
import { worksOf } from './works';

const total = (xs: readonly number[]): number => xs.reduce((n, x) => n + x, 0);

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
    income: TYPE_IDS.map((_, i) => lastMean(rows, (r) => r.income[i] ?? 0)),
    costs: {
      power: lastMean(rows, (r) => r.power),
      internet: lastMean(rows, (r) => r.net),
      marketing: lastMean(rows, (r) => r.ads),
    },
    parts: total(rows.map((r) => r.parts)) + b.s.minute.parts,
    busy: lastMean(rows, (r) => r.busy),
    failed: lastMean(rows, (r) => total(r.failed)),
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
    market: shop.open >= UNLOCK.marketing ? marketSnap(trade, shop, worksOf(this)) : null,
  };
  return trade.view;
}
