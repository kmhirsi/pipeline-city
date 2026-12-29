import { describe, expect, it } from 'vitest';
import type { NowSnap, ResultSnap } from '../sim/snapTypes';
import { reasonWords, resultWords, verdictWords } from './outcome';
import { plan, type } from './testkit';

const NOW: NowSnap = { jobs: 2.5, cost: 0, rep: 1.2, busy: 0.6, machines: 1 };

describe('what a campaign should do, in words', () => {
  it('says how much, that it is an estimate, and how far it can be off', () => {
    expect(verdictWords(type(), plan())).toStrictEqual({
      tone: 'ok',
      head: 'Likely pays',
      text: 'About $20 a minute more, after its cost. It can be between +$15 and +$25.',
    });
    expect(verdictWords(type(), plan({ gain: 2 }))).toMatchObject({
      head: 'Not sure',
      text: 'Between −$3 and +$7 a minute. It can lose money.',
    });
    expect(verdictWords(type(), plan({ gain: -20 })).head).toBe('Likely loses money');
    expect(verdictWords(type(), plan({ gain: null })).head).toBe('Not known yet');
  });

  it('work the PC cannot do is a clear warning, with what is missing', () => {
    const said = verdictWords(type({ can: 0, missing: ['a TPM', 'ECC memory'] }), plan());
    expect(said).toMatchObject({ tone: 'bad', head: 'Do not start it' });
    expect(said.text).toContain('it needs a TPM and ECC memory');
  });

  it('says whether the machines have time, and what it costs the reputation', () => {
    expect(reasonWords(plan({ rep: 1.2 }), NOW, 'Data')).toMatchObject({
      tone: 'ok',
      head: 'Your PC has time for this',
    });
    expect(reasonWords(plan({ rep: 0.9 }), NOW, 'Data').text).toContain('Your reputation falls from 1.2 to 0.9.');
    expect(reasonWords(plan({ away: 0.2 }), NOW, 'Data').head).toBe('Your PC has no time for this');
    expect(reasonWords(plan({ busy: 0.96 }), { ...NOW, machines: 3 }, 'Data').head).toBe('Your machines would be full');
  });
});

describe('what a campaign really did, in words', () => {
  const r: ResultSnap = { minutes: 20, jobs: [1, 2], others: [2, 1], profit: [20, 23], total: 60, told: 'clear' };

  it('names the money only when the minutes tell it', () => {
    expect(resultWords(r, 15)).toStrictEqual({ tone: 'ok', text: '+$60 in all' });
    expect(resultWords({ ...r, total: -60 }, 15)).toStrictEqual({ tone: 'bad', text: '−$60 in all' });
    expect(resultWords({ ...r, told: 'close' }, 15).text).toBe('Too close to tell');
    expect(resultWords({ ...r, told: 'early', minutes: 5 }, 15).text).toBe('Too early: wait 10 min');
  });
});
