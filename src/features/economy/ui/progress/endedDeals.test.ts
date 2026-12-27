import { describe, expect, it } from 'vitest';
import { ended, job, orders } from './deals.testdata';
import { endedDeals } from './endedDeals';

const contract = {
  client: 'Acme Archives',
  drive: 'Hard drive',
  blocks: 12,
  mirrored: false,
  served: 9,
  missed: 4,
  earned: 20,
  fees: 60,
};

describe('the contracts that ended', () => {
  it('an order shows its bonus only when it was met', () => {
    const both = orders({ ended: [ended('met'), ended('missed')] });
    expect(endedDeals([], both)).toMatchObject([
      { how: 'Met', pay: '$840', good: true },
      { how: 'Missed', pay: '', good: false },
    ]);
  });

  it('puts the newest first and leaves the jobs out', () => {
    const log = [job(), job({ id: 2, type: 'cloud.archive', outcome: 'breached', payout: -40, end: 20, contract })];
    const rows = endedDeals(log, orders({ ended: [ended('met')] }));
    expect(rows.map((r) => r.how)).toStrictEqual(['Breached', 'Met']);
    expect(rows[0]).toMatchObject({ title: 'Cold archive', pay: '-$40', good: false });
  });
});
