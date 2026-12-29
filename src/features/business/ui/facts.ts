// What the laptop says in words: the state of the shop, never what to do about it.

import { CLIENT_TYPES } from '../sim/clientTypes';
import type { AccountsSnap, BusinessSnap, MarketSnap, TypeSnap } from '../sim/snapTypes';
import * as verdict from '../sim/verdict';
import * as fmt from './format';

export type Tone = 'ok' | 'warn' | 'bad' | 'plain';
export interface Fact {
  tone: Tone;
  text: string;
  /** Where the player can change it: the button of the line. */
  go?: 'jobs' | 'machine' | 'marketing';
}

const nameOf = (t: { id: TypeSnap['id'] }): string => CLIENT_TYPES[t.id].name;

/** What a type needs that the PC does not have, in words: "a security module and ECC memory". */
export function needs(t: TypeSnap): string {
  const list = t.missing;
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1) ?? ''}`;
}

const ROOM: Readonly<Record<verdict.Room, Fact>> = {
  free: { tone: 'ok', text: 'Yes' },
  nearly: { tone: 'warn', text: 'Just' },
  none: { tone: 'warn', text: 'No' },
};

/** Whether the machines have time for more clients of a type, in a word: with the middle campaign for it. */
export function typeState(t: TypeSnap): Fact {
  if (t.can <= 0) {
    return { tone: 'bad', text: 'Cannot do it' };
  }
  return ROOM[verdict.roomOf(t.campaigns[1] ?? { busy: 0, away: 0 })];
}

/** Whether clients of a type will pay a premium, and what decides it: how much of this work the shop gets, and its reputation with them. */
export function premiumFact(t: TypeSnap): Fact {
  const { known, good, part, soon, partAll, repAll } = t.standing;
  const name = nameOf(t);
  const hold = known * good;
  if (hold >= 0.8) {
    // A campaign that has just started has not changed the requests yet.
    const text =
      part > soon - 0.05
        ? `Premium holds: ${name} is ${fmt.percent(part)} of your requests, and these clients know you for it.`
        : `Premium will hold: with your campaign, ${name} goes from ${fmt.percent(part)} to ${fmt.percent(soon)} of your requests.`;
    return { tone: 'ok', text };
  }
  const why =
    known <= good
      ? `${name} is ${fmt.percent(part)} of your requests. Clients know a shop for it from ${fmt.percent(partAll)}.`
      : `your reputation with these clients is ${Math.round(t.rep)} of 100. They ask for ${Math.round(repAll)}.`;
  return { tone: 'warn', text: `Premium ${hold < 0.3 ? 'will not hold' : 'holds in part'}: ${why}` };
}

const NOT_YET: Fact = { tone: 'plain', text: 'The first full minute is not over yet.' };
const usage = (busy: number): string => `${fmt.percent(busy)} of the PC time was in use in the last minutes.`;

/** Clients that a campaign calls, and that no machine can serve. */
function letDown(m: MarketSnap): TypeSnap | undefined {
  return m.types.find((t) => t.stop !== null && t.can < 1 && t.lost >= 0.05);
}

export function marketingFact(m: MarketSnap, a: AccountsSnap): Fact {
  const sad = letDown(m);
  if (sad) {
    return {
      tone: 'warn',
      text: `${fmt.rate(sad.lost)} ${nameOf(sad)} requests a minute expire: your PC cannot run them.`,
    };
  }
  const worst = verdict.worstCampaign(m);
  if (worst) {
    return {
      tone: 'warn',
      text: `The ${nameOf(worst.type)} campaign likely loses about ${fmt.about(worst.loses)} a minute.`,
    };
  }
  return a.profit === null ? NOT_YET : { tone: a.busy > 0.9 ? 'warn' : 'ok', text: usage(a.busy) };
}

export function marketFact(m: MarketSnap): Fact {
  const here = m.types.filter((t) => t.here);
  const town = here.reduce((n, t) => n + t.town, 0);
  const yours = here.reduce((n, t) => n + t.requests, 0);
  return {
    tone: 'plain',
    text: `The town sends ${fmt.rate(town)} requests a minute. ${fmt.rate(yours)} of them come to you.`,
  };
}

const sum = (xs: readonly number[]): number => xs.reduce((n, x) => n + x, 0);
export const costOf = (a: AccountsSnap): number => a.costs.power + a.costs.internet + a.costs.marketing;

/** Why the shop loses money: nobody pays, the marketing costs too much, or the income is just small. */
function lossFact(a: AccountsSnap, loss: number): Fact {
  const lose = `You lose ${fmt.dollars(loss)} a minute`;
  const income = sum(a.income);
  if (income <= 0) {
    return { tone: 'warn', text: `${lose}: no job was paid in the last minutes.`, go: 'jobs' };
  }
  return a.costs.marketing >= loss
    ? { tone: 'warn', text: `${lose}: the marketing costs more than it brings.`, go: 'marketing' }
    : { tone: 'warn', text: `${lose}: the jobs pay ${fmt.dollars(income)} and the costs are higher.`, go: 'jobs' };
}

export function accountsFact(a: AccountsSnap): Fact {
  if (a.profit === null) {
    return NOT_YET;
  }
  if (a.failed >= 0.05) {
    return {
      tone: 'bad',
      text: `${fmt.rate(a.failed)} jobs a minute crash on your PC. They pay nothing.`,
      go: 'machine',
    };
  }
  const income = sum(a.income);
  if (a.profit < 0) {
    return lossFact(a, -a.profit);
  }
  return {
    tone: 'ok',
    text: `${income > 0 ? `Running costs take ${fmt.percent(costOf(a) / income)} of your income. ` : ''}${usage(a.busy)}`,
  };
}

export const APP_NAMES = {
  marketing: 'Marketing',
  market: 'Market',
  accounts: 'Accounts',
  servers: 'Servers',
} as const;

/** The one-sentence hints that a screen shows until the player puts them away. */
export const HINTS = {
  marketing:
    'Pick the clients that you want more of. Each price and each campaign shows what it should change before you start it.',
  market: 'Your share of each type of client follows your reputation with them, your price and your campaigns.',
  accounts: 'This is what your shop earns and costs a minute, and what your last parts have earned back.',
  servers:
    'Each server has a small computer that is always on. This page asks it how the server is, and works its power button.',
} as const;

export const factFor = (app: Exclude<keyof typeof HINTS, 'servers'>, b: BusinessSnap): Fact => {
  if (app === 'accounts' || !b.market) {
    return accountsFact(b.accounts);
  }
  return app === 'market' ? marketFact(b.market) : marketingFact(b.market, b.accounts);
};
