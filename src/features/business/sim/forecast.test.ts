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
  adds: [0.2, 0.4, 0.6, 0.8],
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

test('a long campaign is worth its length, a short one loses to the build-up', () => {
  expect(fullMinutes(200)).toBeCloseTo(200 - CAMPAIGN.build + CAMPAIGN.fade, 3);
  expect(fullMinutes(1)).toBeLessThan(3);
});
