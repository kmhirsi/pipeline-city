import { describe, expect, it } from 'vitest';
import type { AccountsSnap, CampaignSnap, Forecast, MarketSnap, TypeSnap } from '../sim/snapTypes';
import { accountsFact, factFor, marketFact, marketingFact, needs, premiumFact, typeState, verdict } from './facts';

const type = (over: Partial<TypeSnap> = {}): TypeSnap => ({
  id: 'data',
  level: 2,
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
  standing: { known: 0, good: 1, part: 0.12, soon: 0.12, partAll: 0.34, repAll: 62 },
  adds: [0.2, 0.4, 0.6, 0.8],
  takes: [0, 0, 0, 0],
  rivals: [],
  ...over,
});
const campaign = (over: Partial<CampaignSnap> = {}): CampaignSnap => ({
  id: 1,
  type: 'data',
  budget: 10,
  over: false,
  minutesLeft: 20,
  startedAgo: 20,
  adds: 0.4,
  spent: 200,
  brought: 300,
  ...over,
});
/** A market with one type in it, made from what differs from a usual one. */
const market = (over: Partial<TypeSnap> = {}, campaigns: CampaignSnap[] = []): MarketSnap => ({
  types: [type(over)],
  news: [],
  campaigns,
  budgets: [5, 10, 20, 40],
  rivals: false,
});
const accounts = (over: Partial<AccountsSnap> = {}): AccountsSnap => ({
  profit: 90,
  before: null,
  history: [90],
  income: [100, 0, 0, 0, 0],
  costs: { power: 1, internet: 5, marketing: 4 },
  parts: 0,
  busy: 0.7,
  failed: 0,
  purchases: [],
  ...over,
});
const cast = (over: Partial<Forecast>): Forecast => ({
  budget: 10,
  adds: 0.4,
  served: 0.4,
  takes: 0,
  room: 1,
  cost: 400,
  income: 900,
  verdict: 'fits',
  ...over,
});

describe('the state of a type of client', () => {
  it.each([
    [{ reached: false, level: 9 }, 'Level 9'],
    [{ here: false }, 'None now'],
    [{ here: false, id: 'web' as const }, 'No plan'],
    [{ can: 0 }, 'PC cannot'],
    [{ jobMinutes: null }, 'No job yet'],
    [{ jobMinutes: 0.5 }, 'PC has time'],
    [{ jobMinutes: 30 }, 'PC is full'],
  ])('%o reads "%s"', (over, text) => {
    const t = type(over);
    expect(typeState(t, market(over), 0.5).text).toBe(text);
  });

  it('a type with a campaign says that it runs', () => {
    const m = market({}, [campaign()]);
    expect(typeState(type(), m, 0.5).text).toBe('Running');
  });
});

describe('the line at the top of a screen', () => {
  it('work that expires comes first, then a campaign that loses money, then the use of the PC', () => {
    const expiring = market({ can: 0, lost: 0.3 }, [campaign()]);
    const losing = market({}, [campaign({ brought: 50 })]);
    const earning = market({}, [campaign()]);
    expect(marketingFact(expiring, accounts()).text).toBe(
      '0.30 Data requests a minute expire: your PC cannot run them.',
    );
    expect(marketingFact(losing, accounts()).text).toBe('The Data campaign has cost $200 and brought $50.');
    expect(marketingFact(earning, accounts()).text).toBe('70% of the PC time was in use in the last minutes.');
  });

  it('the market says what the town sends', () => {
    expect(marketFact(market()).text).toBe('The town sends 4.0 requests a minute. 1.0 of them come to you.');
  });

  it('the accounts say what the costs take, or the loss, or that it is too early', () => {
    expect(accountsFact(accounts()).text).toContain('Running costs take 10% of your income.');
    expect(accountsFact(accounts({ profit: -20 }))).toMatchObject({ tone: 'warn', go: 'jobs' });
    expect(accountsFact(accounts({ profit: -20, income: [] })).text).toBe(
      'You lose $20 a minute: no job was paid in the last minutes.',
    );
    expect(accountsFact(accounts({ profit: null })).tone).toBe('plain');
    expect(accountsFact(accounts({ failed: 0.3 }))).toStrictEqual({
      tone: 'bad',
      text: '0.30 jobs a minute crash on your PC. They pay nothing.',
      go: 'machine',
    });
  });

  it('without a market every screen falls back to the accounts', () => {
    const a = accounts();
    expect(factFor('market', { accounts: a, market: null })).toStrictEqual(accountsFact(a));
  });
});

const told = (over: Partial<TypeSnap['standing']>): string =>
  premiumFact(type({ standing: { ...type().standing, ...over } })).text;

describe('the line under the price', () => {
  it('says whether a premium holds, and the one number that decides it', () => {
    expect(told({})).toBe('Premium will not hold: Data is 12% of your requests. Clients know a shop for it from 34%.');
    expect(told({ known: 0.5 })).toContain('Premium holds in part: Data is 12%');
    expect(told({ known: 1, good: 0.1 })).toBe(
      'Premium will not hold: your reputation with these clients is 50 of 100. They ask for 62.',
    );
    expect(told({ known: 1, part: 0.4 })).toBe(
      'Premium holds: Data is 40% of your requests, and these clients know you for it.',
    );
    expect(told({ known: 1, soon: 0.4 })).toBe(
      'Premium will hold: with your campaign, Data goes from 12% to 40% of your requests.',
    );
  });
});

describe('the verdict on a campaign', () => {
  it('says how much other work goes elsewhere', () => {
    expect(verdict(type(), cast({ takes: 0.3 })).text).toBe(
      'Your PC has time for 1.0 more a minute. 0.30 requests a minute of other work go elsewhere.',
    );
  });

  it('work the PC cannot do is a clear warning, with what is missing and what it costs', () => {
    const v = verdict(type({ can: 0, missing: ['a TPM', 'ECC memory'] }), cast({ verdict: 'cannot' }));
    expect(v).toStrictEqual({
      tone: 'bad',
      head: 'Your PC cannot do Data work',
      text: 'It needs a TPM and ECC memory. These requests expire, and that costs reputation with Data clients.',
    });
  });

  it('work the PC can do in part says how much it cannot', () => {
    const v = verdict(type({ can: 0.75, missing: ['128K RAM'] }), cast({ verdict: 'part' }));
    expect(v.text).toBe('Your PC has time for 1.0 more a minute. 25% of this work needs 128K RAM.');
    expect(needs(type({ missing: ['a', 'b', 'c'] }))).toBe('a, b and c');
  });
});
