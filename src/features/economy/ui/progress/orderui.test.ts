import { describe, expect, it } from 'vitest';
import { active, ended, job, offer, orders } from './deals.testdata';
import { lastRun, orderNews } from './orderui';

describe('the last run of a kind of job', () => {
  it('is the time on the CPU of the newest finished job of the kind', () => {
    const log = [job({ finish: 200 }), job({ id: 2 }), job({ id: 3, type: 'db' }), job({ id: 4, outcome: 'expired' })];
    expect(lastRun('loan', { jobLog: log })).toBe(31);
    expect(lastRun('scan', { jobLog: log })).toBeNull();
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
