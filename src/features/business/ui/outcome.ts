// What a campaign should do, and what one really did, in words. Pure.

import { CLIENT_TYPES } from '../sim/clientTypes';
import type { MarketSnap, NowSnap, Plan, ResultSnap, TypeSnap } from '../sim/snapTypes';
import { roomOf, verdictOf } from '../sim/verdict';
import * as facts from './facts';
import * as fmt from './format';

export interface Said {
  tone: facts.Tone;
  head: string;
  text: string;
}

/** A gain with its sign, or "$0" when it rounds to nothing. */
const signed = (n: number): string => (fmt.about(n) === '$0' || n < 0 ? fmt.about(n) : `+${fmt.about(n)}`);

/** The two ends of what an estimate can come to. */
const between = ({ gain, give }: Plan): string => `${signed((gain ?? 0) - give)} and ${signed((gain ?? 0) + give)}`;

/** The headline of a plan: what it does to the profit, and how sure that is. */
export function verdictWords(t: TypeSnap, p: Plan): Said {
  const { name } = CLIENT_TYPES[t.id];
  const size = fmt.about(Math.abs(p.gain ?? 0));
  const all: Record<ReturnType<typeof verdictOf>, Said> = {
    cannot: {
      tone: 'bad',
      head: 'Do not start it',
      text: `Your PC cannot do ${name} work: it needs ${facts.needs(t)}. These requests expire and cost reputation.`,
    },
    unknown: { tone: 'plain', head: 'Not known yet', text: `No ${name} job is done yet, so nothing is measured.` },
    pays: {
      tone: 'ok',
      head: 'Likely pays',
      text: `About ${size} a minute more, after its cost. It can be between ${between(p)}.`,
    },
    unsure: { tone: 'warn', head: 'Not sure', text: `Between ${between(p)} a minute. It can lose money.` },
    loses: {
      tone: 'bad',
      head: 'Likely loses money',
      text: `About ${size} a minute less than now. It can be between ${between(p)}.`,
    },
  };
  return all[verdictOf(t, p)];
}

/** A reputation that falls by this part is told. */
const FALLS = 0.95;

/** What holds a plan back, or that nothing does: the time of the machines, then the reputation, then the work that goes elsewhere. */
export function reasonWords(p: Plan, now: NowSnap, name: string): Said {
  const isOne = now.machines <= 1;
  const [who, have] = isOne ? ['Your PC', 'has'] : ['Your machines', 'have'];
  const room = roomOf(p);
  if (room === 'none') {
    const text = `${fmt.percent(p.away)} of all clients would find no place and leave.`;
    return { tone: 'warn', head: `${who} ${have} no time for this`, text };
  }
  const lower =
    p.rep < now.rep * FALLS ? ` Your reputation falls from ${now.rep.toFixed(1)} to ${p.rep.toFixed(1)}.` : '';
  if (room === 'nearly') {
    return { tone: 'warn', head: `${who} would be full`, text: `Clients wait longer.${lower}` };
  }
  const text =
    lower === ''
      ? 'It costs other work: the town takes you for a specialist.'
      : `But ${name} jobs make clients wait longer.${lower}`;
  return { tone: lower === '' ? 'ok' : 'warn', head: `${who} ${have} time for this`, text };
}

/** Why there is a limit, beside the places for the campaigns. */
export const LIMIT =
  'The town listens to two at a time. With two, each does 20% less and takes clients from the other.';

export const runningNow = (m: MarketSnap): MarketSnap['campaigns'] => m.campaigns.filter((c) => !c.over);

/** What a campaign really did, against the minutes before it. */
export function resultWords(r: ResultSnap, judge: number): Pick<Said, 'tone' | 'text'> {
  if (r.told === 'early') {
    return { tone: 'plain', text: `Too early: wait ${fmt.minutes(judge - r.minutes)}` };
  }
  if (r.told === 'close') {
    return { tone: 'plain', text: 'Too close to tell' };
  }
  return { tone: r.total < 0 ? 'bad' : 'ok', text: `${fmt.gain(r.total)} in all` };
}

/** What a card does to the profit: a tone and a few words. */
export function gainWords(t: TypeSnap, p: Plan): Pick<Said, 'tone' | 'text'> {
  const verdict = verdictOf(t, p);
  if (verdict === 'cannot' || p.gain === null) {
    return verdict === 'cannot'
      ? { tone: 'bad', text: 'Your PC cannot do it' }
      : { tone: 'plain', text: 'Profit not known yet' };
  }
  if (verdict === 'unsure') {
    return { tone: 'warn', text: `Profit: ${signed(p.gain - p.give)} to ${signed(p.gain + p.give)}` };
  }
  const size = fmt.about(p.gain);
  return p.gain > 0 ? { tone: 'ok', text: `Profit: about +${size}` } : { tone: 'bad', text: `Profit: about ${size}` };
}
