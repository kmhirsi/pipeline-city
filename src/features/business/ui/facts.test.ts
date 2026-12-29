import { describe, expect, it, test } from 'vitest';
import type { AccountsSnap, MarketSnap, TypeSnap } from '../sim/snapTypes';
import { accountsFact, factFor, marketFact, marketingFact, needs, premiumFact, typeState } from './facts';
import { campaign, market, plan, type } from './testkit';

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
describe('the time of the machines for more clients of a type', () => {
  it.each([
    [{ can: 0 }, 'Cannot do it'],
    [{}, 'Yes'],
    [{ campaigns: [plan(), plan({ busy: 0.96 })] }, 'Just'],
    [{ campaigns: [plan(), plan({ busy: 0.97, away: 0.2 })] }, 'No'],
  ])('%o reads "%s"', (over, text) => {
    expect(typeState(type(over)).text).toBe(text);
  });
});

/** A market with a campaign that runs for its one type. */
const running = (over: Partial<TypeSnap>): MarketSnap => market([type(over)], [campaign()]);

describe('the line at the top of a screen', () => {
  it('work that expires comes first, then a campaign that loses money, then the use of the PC', () => {
    const expiring = running({ can: 0, lost: 0.3, stop: plan() });
    const losing = running({ stop: plan({ gain: 12 }) });
    const earning = running({ stop: plan({ gain: -12 }) });
    expect(marketingFact(expiring, accounts()).text).toBe(
      '0.30 Data requests a minute expire: your PC cannot run them.',
    );
    expect(marketingFact(losing, accounts()).text).toBe('The Data campaign likely loses about $12 a minute.');
    expect(marketingFact(earning, accounts()).text).toBe('70% of the PC time was in use in the last minutes.');
  });

  it('the market says what the town sends', () => {
    const m = market([type()]);
    expect(marketFact(m).text).toBe('The town sends 4.0 requests a minute. 1.0 of them come to you.');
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

test('what a type needs reads as a list', () => {
  expect(needs(type({ missing: ['a TPM'] }))).toBe('a TPM');
  expect(needs(type({ missing: ['a', 'b', 'c'] }))).toBe('a, b and c');
});
