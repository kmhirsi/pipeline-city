// What the laptop says in words: the state of the shop, never what to do about it.

import { CLIENT_TYPES } from '../sim/clientTypes';
import { roomFor } from '../sim/forecast';
import type { AccountsSnap, BusinessSnap, CampaignSnap, Forecast, MarketSnap, TypeSnap } from '../sim/snapTypes';
import * as fmt from './format';

type Tone = 'ok' | 'warn' | 'bad' | 'plain';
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

/** The state of a type under its name on the marketing screen. */
export function typeState(t: TypeSnap, m: MarketSnap, busy: number): Fact {
  if (!t.reached) {
    return { tone: 'plain', text: `Level ${t.level}` };
  }
  if (!t.here) {
    return { tone: 'plain', text: t.id === 'web' ? 'No plan' : 'None now' };
  }
  if (m.campaigns.some((c) => c.type === t.id && !c.over)) {
    return { tone: 'plain', text: 'Running' };
  }
  if (t.can <= 0) {
    return { tone: 'bad', text: 'PC cannot' };
  }
  const room = roomFor(t, busy);
  if (room === null) {
    return { tone: 'plain', text: 'No job yet' };
  }
  return room > 0.15 ? { tone: 'ok', text: 'PC has time' } : { tone: 'warn', text: 'PC is full' };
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

function lossOf(m: MarketSnap, c: CampaignSnap): Fact | null {
  const t = m.types.find((x) => x.id === c.type);
  if (t && t.can < 1 && t.lost >= 0.05) {
    return {
      tone: 'warn',
      text: `${fmt.rate(t.lost)} ${nameOf(t)} requests a minute expire: your PC cannot run them.`,
    };
  }
  return c.startedAgo > 12 && c.brought < c.spent
    ? {
        tone: 'warn',
        text: `The ${CLIENT_TYPES[c.type].name} campaign has cost ${fmt.dollars(c.spent)} and brought ${fmt.dollars(c.brought)}.`,
      }
    : null;
}

export function marketingFact(m: MarketSnap, a: AccountsSnap): Fact {
  const running = m.campaigns.filter((c) => !c.over);
  for (const c of running) {
    const loss = lossOf(m, c);
    if (loss) {
      return loss;
    }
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

/** What the forecast means for the PC: a head and a line. */
export function verdict(t: TypeSnap, f: Forecast): { tone: Tone; head: string; text: string } {
  const name = nameOf(t);
  const some = t.can < 1 && t.can > 0 ? ` ${fmt.percent(1 - t.can)} of this work needs ${needs(t)}.` : '';
  const room = `Your PC has time for ${fmt.rate(f.room ?? 0)} more a minute.`;
  const all: Record<Forecast['verdict'], { tone: Tone; head: string; text: string }> = {
    cannot: {
      tone: 'bad',
      head: `Your PC cannot do ${name} work`,
      text: `It needs ${needs(t)}. These requests expire, and that costs reputation with ${name} clients.`,
    },
    unknown: {
      tone: 'plain',
      head: 'Not measured yet',
      text: `No ${name} job is done yet, so its time is not known.${some}`,
    },
    full: {
      tone: 'warn',
      head: 'Your PC is full',
      text: `New requests wait, and take the place of other work.${some}`,
    },
    part: { tone: 'warn', head: 'More than your PC has time for', text: `${room}${some}` },
    fits: { tone: 'ok', head: 'Your PC has time for these', text: `${room}${some}` },
  };
  const { [f.verdict]: said } = all;
  return f.takes < 0.05
    ? said
    : { ...said, text: `${said.text} ${fmt.rate(f.takes)} requests a minute of other work go elsewhere.` };
}

export const APP_NAMES = {
  marketing: 'Marketing',
  market: 'Market',
  accounts: 'Accounts',
  servers: 'Servers',
} as const;

/** The one-sentence hints that a screen shows until the player puts them away. */
export const HINTS = {
  marketing: 'Pick a type of client, set your price for it, and pay for a campaign to bring more of its requests.',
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
