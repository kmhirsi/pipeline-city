import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { newAcceptBook } from '../../sim/acceptBook';
import { active, data, drive, held, job, offer, orders } from '../progress/deals.testdata';
import { driveRows } from './drives';
import { expectRows } from './expect';
import { dataOffer, orderOffer } from './offers';
import { logRows, ruleRows } from './ruleRows';

const fact = (c: ReturnType<typeof dataOffer>, label: string) => c.facts.find((f) => f.label === label);
/** What the shop has for an offer when this is the only drive. */
const lacks = (o: Parameters<typeof drive>[0]) => dataOffer(data(), [drive(o)]).lacks;

describe('the cards of client orders', () => {
  it('a batch says how many, how long and what it adds', () => {
    const c = orderOffer(offer(), { jobLog: [] }, false);
    expect(c).toMatchObject({
      title: '14 x Loan plan',
      sub: 'Acme Archives, in 20m',
      pay: '$840',
      why: null,
      good: false,
    });
    expect(fact(c, 'Your last one')).toMatchObject({ tone: 'plain', text: 'Not tried yet' });
  });

  it('a batch compares its time with the last run', () => {
    const s = { jobLog: [job()] };
    expect(orderOffer(offer(), s, false).good).toBe(true);
    const short = orderOffer(offer({ duration: 14 * 31 - 1 }), s, false);
    expect(fact(short, 'Your last one')).toMatchObject({ tone: 'warn', text: '31s, too little time' });
  });

  it('a rush says its limit, and by how much the last run was too slow', () => {
    const c = orderOffer(offer({ limit: 27 }), { jobLog: [job()] }, false);
    expect(fact(c, 'Target')?.text).toBe('Each job runs in 27s');
    expect(fact(c, 'Your last one')?.text).toBe('31s, 4s too slow');
  });

  it('cannot be taken without its part, or while another order runs', () => {
    expect(orderOffer(offer({ missing: ['a TPM'] }), {}, false).why).toBe('Needs a TPM');
    expect(orderOffer(offer(), {}, true).why).toBe('One order at a time');
  });
});

describe('the cards of data to keep', () => {
  it('an offer has the same four facts as a contract that runs, and the rent of the whole time', () => {
    const c = dataOffer(data(), [drive()]);
    expect(c).toMatchObject({ sub: 'Acme Archives, 6K for 25m', pay: '$375', good: true, why: null });
    expect(c.facts.map((f) => f.text)).toStrictEqual([
      'Each read in 1m 30s',
      '4s a read, PC 1',
      '4 misses allowed',
      '$5, then $40',
    ]);
  });

  it('names the part of the shop that would let it be taken', () => {
    expect(dataOffer(data(), [drive({ free: 2 })]).why).not.toBeNull();
    expect(lacks({ free: 2 })).toBe('storage');
    expect(lacks({ why: 'Hard drive cannot store files: Paged OS 2.0 or better' })).toBe('os');
    expect(lacks({ why: 'PC 1 is off: the OS must be up' })).toBeUndefined();
    expect(dataOffer(data())).toMatchObject({ good: false, why: null });
  });
});

describe('the drives to choose from', () => {
  const second = drive({ machine: 2, on: 'PC 2', deviceId: 'd2' });

  it('gives the best first with its mark, then the rest with the reason', () => {
    const rows = driveRows([drive({ why: 'PC 1 is off: the OS must be up' }), second], data());
    expect(rows.map((r) => [r.name, r.verdict.text, r.best])).toStrictEqual([
      ['PC 2, Hard drive', 'Fits', true],
      ['PC 1, Hard drive', 'It is off', false],
    ]);
  });

  it('says what makes room on a full drive', () => {
    const [full] = driveRows([drive({ free: 0 })], data()),
      [kept] = driveRows([drive({ reserve: 4 })], data());
    expect(full?.verdict.text).toBe('Too full');
    expect(full?.sub).toMatch(/^0K free, it needs/u);
    expect(kept?.sub).toMatch(/Give data more room there/u);
  });

  it('a busy drive can be chosen, but it is not the best; the drive that has the data is not in the list', () => {
    const rows = driveRows([drive(), { ...second, missed: true }], data(), { machine: 1, deviceId: 'd1' });
    expect(rows).toMatchObject([{ machine: 2, best: false, why: null, verdict: { text: 'Too busy', tone: 'warn' } }]);
  });
});

describe('the rules', () => {
  const book = newAcceptBook(),
    with_ = (o: Partial<typeof book>, known = true) =>
      snap({
        baseTick: 500,
        orders: orders({ active: active() }),
        contracts: {
          open: true,
          offers: [data()],
          active: [held()],
          rules: {
            rules: book.rules,
            log: [],
            ...o,
            known: { 'cloud.archive': known, 'cloud.hot': false, batch: true },
          },
        },
      });

  it('are off, cannot be used before the first one, and say what they do', () => {
    expect(ruleRows(with_({}, false))[0]).toMatchObject({ on: false, known: false, state: { text: 'Not yet' } });
    expect(ruleRows(with_({}))[0]?.state.text).toBe('Off');
    const on = { ...book.rules, 'cloud.archive': { on: true, least: 0, most: 1 } };
    expect(ruleRows(with_({ rules: on }))[0]?.state.text).toBe('Waits: 1 run');
  });

  it('steps stop at their ends', () => {
    const [archive, , batch] = ruleRows(with_({}));
    expect(archive?.steps[0]).toMatchObject({ text: 'Any', less: null, more: { least: 5 } });
    expect(batch?.steps[1]).toMatchObject({ text: '90%', less: { most: 80 }, more: { most: 100 } });
  });

  it('the log offers what was skipped while it is still open', () => {
    const line = {
        tick: 440,
        rule: 'cloud.archive',
        offer: '4',
        client: 'Acme',
        took: false,
        text: 'it pays $5',
      } as const,
      rows = logRows(with_({ log: [line, { ...line, offer: '9', took: true }] }));
    expect(rows[0]).toMatchObject({ ago: '1m ago', open: { offer: '4', data: true, left: '5m' } });
    expect(rows[1]?.open).toBeNull();
  });
});

describe('what other clients expect', () => {
  it('has a row for each type that was served, with its own numbers', () => {
    const [row, ...rest] = expectRows(snap({ jobLog: [job(), job({ id: 2, late: true })] }));
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({ onTime: '1 of 2', tone: 'warn' });
    expect(expectRows(snap({ jobLog: [] }))).toHaveLength(0);
  });
});
