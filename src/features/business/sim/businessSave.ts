// The business in a save: its state as it is and the place in its random stream. A saved block is untrusted and may be older than the code, so
// each field is read against a fresh state: one that is missing or of another kind starts fresh.

import type { Trade } from './trade';
import { eachType, RIVAL_IDS, TYPE_IDS } from './clientTypes';
import { CAMPAIGN, LEDGER, MARKET, PRICE_LEVELS, PRICES, REP, RIVAL } from './config';
import { clamp } from './market';
import { noMinutes } from './result';
import { newRow, newState } from './state';
import type { BusinessState, Campaign, NewsItem, Purchase, Row, SavedBusiness } from './types';

/** A deep copy as the save file holds it. */
// oxlint-disable-next-line unicorn/prefer-structured-clone, typescript/no-unsafe-return -- a JSON round trip of a `T` is a `T` for these plain records
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** The save's part, or nothing before the accounts open. */
export const saveBusiness = (b: Trade): { business?: SavedBusiness } =>
  b.s.opened === null ? {} : { business: { state: plain(b.s), rng: b.rng.getState() } };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The block must be a block; what is in it is read field by field (`restoreBusiness`). */
export function checkBusiness(x: unknown): void {
  if (x !== undefined && !isRecord(x)) {
    throw new Error('save: business must be an object');
  }
}

/** `like`, with each value of `raw` that is of the same kind in its place. A list is taken as it is: its items are read one by one. */
function fill(like: unknown, raw: unknown): unknown {
  if (isRecord(like)) {
    const from = isRecord(raw) ? raw : {};
    return Object.fromEntries(Object.entries(like).map(([k, v]) => [k, fill(v, from[k])]));
  }
  if (Array.isArray(like)) {
    return Array.isArray(raw) ? raw : like;
  }
  if (like === null || typeof like === 'number') {
    return Number.isFinite(raw) ? raw : like;
  }
  return typeof raw === typeof like ? raw : like;
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `fill` gives back the shape of `like`
const read = <T>(like: T, raw: unknown): T => fill(like, raw) as T;

const items = <T>(list: unknown, one: (raw: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(list) ? list : []).flatMap((x: unknown) => {
    const item = isRecord(x) ? one(x) : null;
    return item === null ? [] : [item];
  });

const isTypeId = (x: unknown): boolean => TYPE_IDS.some((t) => t === x);

const FRESH_CAMPAIGN: Campaign = {
  id: 0,
  type: 'everyday',
  budget: 1,
  power: 0,
  start: 0,
  end: null,
  over: true,
  spent: 0,
  before: null,
  since: noMinutes(1),
};

/** A campaign from before the results were kept has no `before`: its result is not told. */
function readCampaign(raw: Record<string, unknown>): Campaign | null {
  const { type, before, since } = raw;
  return isTypeId(type)
    ? {
        ...read(FRESH_CAMPAIGN, raw),
        before: isRecord(before) ? read(noMinutes(1), before) : null,
        since: read(noMinutes(1), since),
      }
    : null;
}

const FRESH_NEWS: NewsItem = { id: 0, at: 0, type: 'everyday', text: '', up: true };
const MOVES: readonly NonNullable<NewsItem['move']>['kind'][] = ['cut', 'ad', 'raise'];

function readNews(raw: Record<string, unknown>): NewsItem | null {
  const n = read(FRESH_NEWS, raw);
  if (!isTypeId(raw['type'])) {
    return null;
  }
  const { mul, move, done } = raw;
  const late = done === true ? { done } : {};
  if (typeof mul === 'number' && mul > 0.5 && mul < 2) {
    return { ...n, mul, ...late };
  }
  const rival = isRecord(move) ? RIVAL_IDS.find((r) => r === move['rival']) : undefined;
  const kind = isRecord(move) ? MOVES.find((k) => k === move['kind']) : undefined;
  return rival === undefined || kind === undefined ? null : { ...n, move: { rival, kind }, ...late };
}

/** One number for each type (a save from before a type came has fewer). */
const byType = (raw: unknown): number[] =>
  TYPE_IDS.map((_, i): number => {
    const x: unknown = Array.isArray(raw) ? raw[i] : 0;
    return typeof x === 'number' && Number.isFinite(x) ? x : 0;
  });

const readRow = (raw: unknown): Row => {
  const row = read(newRow(), raw);
  const { income, done, lost, failed } = row;
  return { ...row, income: byType(income), done: byType(done), lost: byType(lost), failed: byType(failed) };
};

const FRESH_PURCHASE: Purchase = {
  tick: 0,
  names: [],
  price: 0,
  before: null,
  payThen: 1,
  sum: 0,
  minutes: 0,
  earned: 0,
  paid: false,
};

function readPurchase(raw: Record<string, unknown>): Purchase {
  const p = read(FRESH_PURCHASE, raw);
  return { ...p, names: p.names.map(String), payThen: p.payThen > 0 ? p.payThen : 1 };
}

/** The values the market multiplies with stay inside their bounds, whatever the file says. */
function inBounds(s: BusinessState): BusinessState {
  for (const type of TYPE_IDS) {
    const t = s.types[type];
    t.rep = clamp(t.rep, [REP.min, REP.max]);
    t.price = PRICE_LEVELS.find((p) => p === t.price) ?? 'normal';
    t.pricePull = clamp(t.pricePull, [PRICES.premium.pull, PRICES.cheap.pull]);
    t.focus = clamp(t.focus, [0.05, 20]);
    t.boost = clamp(t.boost, [0, CAMPAIGN.most]);
    t.demand = clamp(t.demand, MARKET.demand);
    t.goal = clamp(t.goal, MARKET.demand);
    for (const id of RIVAL_IDS) {
      const r = s.rivals[type][id];
      r.mul = clamp(r.mul, [1, RIVAL.most]);
      r.cuts = Math.round(clamp(r.cuts, [0, 4]));
    }
  }
  s.rep = clamp(s.rep, [0.1, 10]);
  return s;
}

/** Puts a saved block back (none: the business stays as a new game starts it). */
export function restoreBusiness(b: Trade, saved: { state?: unknown; rng?: unknown } | undefined): void {
  if (saved === undefined) {
    return;
  }
  const s = read(newState(), saved.state);
  b.s = inBounds({
    ...s,
    types: eachType((t) => s.types[t]),
    minute: readRow(s.minute),
    rows: items(s.rows, readRow).slice(-LEDGER.rows),
    campaigns: items(s.campaigns, readCampaign),
    news: items(s.news, readNews),
    purchases: items(s.purchases, readPurchase).slice(-LEDGER.parts),
  });
  if (typeof saved.rng === 'number' && Number.isInteger(saved.rng)) {
    b.rng.setState(saved.rng);
  }
}
