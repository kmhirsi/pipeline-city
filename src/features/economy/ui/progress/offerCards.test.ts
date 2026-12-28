import { describe, expect, it } from 'vitest';
import { active, data, held, job, offer } from './deals.testdata';
import { dataOffer, dataRunning, orderOffer, orderRunning } from './offerCards';

describe('the cards of client orders', () => {
  it('a batch says how many, how long and what it adds', () => {
    const c = orderOffer(offer(), { jobLog: [] }, false);
    expect(c).toMatchObject({ title: '14 x Loan plan', sub: 'in 20m', pay: '$840', left: '10m', why: null });
    expect(c.says).toStrictEqual({ tone: 'ask', text: 'Not tried yet' });
  });

  it('a batch compares its time with the last run', () => {
    const s = { jobLog: [job()] };
    expect(orderOffer(offer(), s, false).says.tone).toBe('ok');
    expect(orderOffer(offer({ duration: 14 * 31 - 1 }), s, false).says).toStrictEqual({
      tone: 'slow',
      text: 'Too little time',
    });
  });

  it('a rush says its limit, and by how much the last run was too slow', () => {
    const s = { jobLog: [job()] };
    expect(orderOffer(offer({ limit: 27 }), s, false)).toMatchObject({
      sub: '27s each at most',
      says: { tone: 'slow', text: '4s too slow' },
    });
    expect(orderOffer(offer({ limit: 31 }), s, false).says.tone).toBe('ok');
  });

  it('cannot be taken without its part, or while another order runs', () => {
    expect(orderOffer(offer({ missing: ['a TPM'] }), {}, false).why).toBe('Needs a TPM');
    expect(orderOffer(offer(), {}, true).why).toBe('One at a time');
  });

  it('a running order warns when it falls behind', () => {
    expect(orderRunning(active(), {})).toMatchObject({ progress: 0.5, sub: '5 of 10 done', says: { tone: 'ok' } });
    expect(orderRunning(active({ done: 2 }), {}).says.tone).toBe('ok');
    expect(orderRunning(active({ done: 1 }), {}).says).toStrictEqual({ tone: 'slow', text: 'Behind' });
  });
});

const lacks = (why: string) => dataOffer(data({ canAccept: false, why })).lacks;

describe('the cards of data to keep', () => {
  it('an offer says its size, its time and the rent of the whole time', () => {
    expect(dataOffer(data())).toMatchObject({ sub: '6K for 25m', pay: '$375', left: '5m', why: null, drives: [] });
  });

  it('asks for a drive only when two can hold it', () => {
    const two = [
      { deviceId: 'd1', name: 'Hard drive', why: null },
      { deviceId: 'd2', name: 'SSD', why: null },
    ];
    expect(dataOffer(data({ drives: two })).drives.map((d) => d.id)).toStrictEqual(['d1', 'd2']);
  });

  it('names the part of the shop that would let it be taken', () => {
    expect(lacks('needs 6 free blocks')).toBe('storage');
    expect(lacks('needs Paged OS 2.0')).toBe('os');
    expect(lacks('the OS must be up')).toBeUndefined();
    expect(dataOffer(data()).lacks).toBeUndefined();
  });

  it('says in few words why no drive takes it, and all of it in the tooltip', () => {
    const c = dataOffer(data({ canAccept: false, why: 'the OS must be up' }));
    expect(c.says).toStrictEqual({ tone: 'no', text: 'The OS is off' });
    expect(c.more).toContain('The OS must be up.');
  });

  it('running data says what it earned less the fees, and warns before it is too late', () => {
    expect(dataRunning(held())).toMatchObject({ pay: '$270', progress: 0.75, says: { tone: 'ok' } });
    expect(dataRunning(held({ missed: 3 })).says).toStrictEqual({ tone: 'slow', text: '3 of 4 missed' });
    expect(dataRunning(held({ health: 'lost' })).says.tone).toBe('no');
    expect(dataRunning(held({ earned: 5 })).pay).toBe('-$5');
  });
});
