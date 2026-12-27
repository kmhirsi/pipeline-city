import { describe, expect, it } from 'vitest';
import type { JobLogEntry } from '@/features/jobs/sim/joblog';
import type { OrderOfferSnap, OrderSnap, OrdersSnap } from '../../sim/orders/snapTypes';
import { endedView, lastRun, orderNews, orderOfferView, orderView } from './orderui';

const offer = (o: Partial<OrderOfferSnap> = {}): OrderOfferSnap => ({
  id: '3-6-batch',
  kind: 'loan',
  client: 'Acme Archives',
  count: 14,
  duration: 1200,
  limit: null,
  bonus: 840,
  left: 600,
  missing: [],
  ...o,
});
const active = (o: Partial<OrderSnap> = {}): OrderSnap => ({
  id: '3-6-batch',
  kind: 'loan',
  client: 'Acme Archives',
  count: 10,
  duration: 1000,
  limit: null,
  bonus: 840,
  done: 5,
  left: 600,
  ...o,
});
const job = (o: Partial<JobLogEntry> = {}): JobLogEntry => ({
  id: 1,
  type: 'loan',
  scale: 1,
  outcome: 'done',
  arrival: 0,
  start: 100,
  ran: 110,
  finish: 141,
  end: 141,
  deadline: 900,
  payout: 30,
  late: false,
  attempts: 1,
  os: 1,
  ...o,
});
const orders = (o: Partial<OrdersSnap> = {}): OrdersSnap => ({
  offers: [],
  active: null,
  ended: [],
  known: true,
  ...o,
});
const ended = (how: OrdersSnap['ended'][number]['how']): OrdersSnap['ended'][number] => {
  const { id, kind, client, count, done, bonus, limit } = active();
  return { id, kind, client, count, done, bonus, limit, how, tick: 9 };
};
const texts = (facts: { text: string }[]): string[] => facts.map((f) => f.text);

describe('the cards of client orders', () => {
  it('a batch says how many, how long and what it adds', () => {
    const v = orderOfferView(offer(), { jobLog: [] });
    expect(v.title).toBe('14 x Loan plan');
    expect(v.tag.label).toBe('Batch');
    expect(texts(v.facts)).toStrictEqual(['in 20m 00s', '$840 bonus', 'You have not run one lately']);
    expect(v.why).toBeNull();
  });

  it('a rush says its limit beside the last run, which warns when it was too slow', () => {
    const s = { jobLog: [job()] };
    const slow = orderOfferView(offer({ limit: 27 }), s);
    expect(texts(slow.facts)).toContain('each must run in 27s');
    expect(slow.facts.at(-1)).toMatchObject({ risk: true });
    expect(slow.facts.at(-1)?.text).toMatch(/^Your last ran 31s/u);
    expect(orderOfferView(offer({ limit: 31 }), s).facts.at(-1)?.risk).toBeUndefined();
  });

  it('the last run is the time on the CPU of the newest finished job of the kind', () => {
    const log = [job({ finish: 200 }), job({ id: 2 }), job({ id: 3, type: 'db' }), job({ id: 4, outcome: 'expired' })];
    expect(lastRun('loan', { jobLog: log })?.ticks).toBe(31);
    expect(lastRun('scan', { jobLog: log })).toBeNull();
  });

  it('says what the PC lacks', () => {
    expect(orderOfferView(offer({ missing: ['a TPM'] }), {}).why).toBe('Needs a TPM');
  });

  it('a running order warns when it falls behind', () => {
    expect(orderView(active(), {}).facts[0]?.risk).toBeUndefined();
    expect(orderView(active({ done: 2 }), {}).facts[0]?.risk).toBeUndefined();
    expect(orderView(active({ done: 1 }), {}).facts[0]?.risk).toBe(true);
    expect(orderView(active(), {})).toMatchObject({ progress: 0.5, count: '5 of 10' });
  });

  it('an order that ended shows its bonus only when it was met', () => {
    expect(endedView(ended('met'))).toMatchObject({ label: 'Met', pay: '$840' });
    expect(endedView(ended('missed'))).toMatchObject({ label: 'Missed', pay: null });
  });
});

describe('the toasts of client orders', () => {
  it('say how an order ended, once', () => {
    const now = orders({ ended: [ended('met')] });
    expect(orderNews(orders(), now)).toMatchObject({ good: true, jobs: true });
    expect(orderNews(orders(), now)?.text).toContain('$840');
    expect(orderNews(now, now)).toBeNull();
    const missed = orders({ ended: [ended('missed')] }),
      stopped = orders({ ended: [ended('stopped')] });
    expect(orderNews(orders(), missed)?.text).toContain('No bonus');
    expect(orderNews(orders(), stopped)).toBeNull();
  });

  it('tell of new offers only to a player who takes orders and has none now', () => {
    const before = orders({ offers: [offer()] });
    const fresh = [offer({ id: '4-6-batch' })];
    expect(orderNews(before, orders({ offers: fresh }))?.text).toMatch(/new client orders/u);
    expect(orderNews(before, orders({ offers: fresh, known: false }))).toBeNull();
    const busy = orders({ offers: fresh, active: active() });
    expect(orderNews(before, busy)).toBeNull();
    expect(orderNews(before, before)).toBeNull();
  });
});
