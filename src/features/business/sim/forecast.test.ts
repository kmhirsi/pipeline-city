import { expect, test } from 'vitest';
import { CAMPAIGN } from './config';
import { forecast, fullMinutes, roomFor } from './forecast';
import type { MarketSnap, TypeSnap } from './snapTypes';

const type = (over: Partial<TypeSnap> = {}): TypeSnap => ({
  id: 'web',
  level: 4,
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
  standing: { known: 0, good: 1, part: 0.2, soon: 0.2, partAll: 0.4, repAll: 60 },
  adds: [0.2, 0.4, 0.6, 0.8],
  takes: [0, 0, 0, 0],
  rivals: [],
  ...over,
});
const market = (t: TypeSnap): MarketSnap => ({
  types: [t],
  news: [],
  campaigns: [],
  budgets: [5, 10, 20, 40],
  rivals: false,
});
const plan = (t: TypeSnap, busy: number) => forecast(market(t), busy, { type: t, budget: 1, length: 1 });

test('the free time of the PC decides how many of the new requests it can take', () => {
  expect(roomFor(type(), 0.5)).toBe(1);
  expect(plan(type(), 0.5)).toMatchObject({ verdict: 'fits', served: 0.4, cost: 10 * CAMPAIGN.lengths[1] });
  expect(plan(type(), 0.9)).toMatchObject({ verdict: 'part' });
  expect(plan(type(), 1)).toMatchObject({ verdict: 'full', served: 0 });
});

test('work the PC cannot do brings no money, and an unmeasured type says so', () => {
  expect(plan(type({ can: 0 }), 0)).toMatchObject({ verdict: 'cannot', served: 0, income: 0 });
  expect(plan(type({ pay: null, jobMinutes: null }), 0)).toMatchObject({ verdict: 'unknown', income: null });
});

test('the work that goes elsewhere costs its pay, and leaves its PC time to the new work', () => {
  const t = type({ takes: [0, 0.25, 0, 0] });
  const m: MarketSnap = { ...market(t), types: [t, type({ id: 'data', pay: 160, jobMinutes: 1 })] };
  const f = forecast(m, 1, { type: t, budget: 1, length: 1 });
  expect(f).toMatchObject({ verdict: 'fits', takes: 0.25, room: 0.5, served: 0.4 });
  expect(f.income).toBeCloseTo(0, 6); // 0.4 new ones at $100, and 0.25 of $160 lost
});

test('a long campaign is worth its length, a short one loses to the build-up', () => {
  expect(fullMinutes(200)).toBeCloseTo(200 - CAMPAIGN.build + CAMPAIGN.fade, 3);
  expect(fullMinutes(1)).toBeLessThan(3);
});
