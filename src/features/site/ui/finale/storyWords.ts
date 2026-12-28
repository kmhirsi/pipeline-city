// What the last card says (`RoomFull.tsx`): the player's own story. Pure.

import { fmtMoney } from '@/core/ui/logic';
import { CLIENT_TYPES, typeOfClass } from '@/features/business/sim/clientTypes';
import type { ClientType } from '@/features/business/sim/types';
import { JOB_DEX } from '@/features/jobs/sim/jobdex';
import type { Snapshot } from '@/worker/game/game';
import type { MachineSummary } from '@/worker/protocol';
import { percentOf } from '../goalWords';
import type { Story } from './story';

/** A line of the story: what it is, the number, and what it means. */
export interface Fact {
  id: 'time' | 'pc' | 'clients' | 'money' | 'busiest' | 'work';
  icon: 'clock' | 'power' | 'star' | 'dollar' | 'rack' | 'stats';
  name: string;
  value: string;
  more: string;
}

const count = (n: number, one: string): string =>
  `${Math.floor(n).toLocaleString('en-US')} ${one}${Math.floor(n) === 1 ? '' : 's'}`;

/** "3 h 42 min". */
export function spent(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60)),
    h = Math.floor(min / 60);
  return h === 0 ? `${min} min` : `${h} h ${min % 60} min`;
}

const date = (ms: number): string =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** A type of client that sent this part of all jobs is what the player works for; under it the player serves everyone. */
const KNOWN_FOR = 0.4;

/** The jobs done by type of client, the most first. */
export function workOf(dex: Snapshot['dex']): { type: ClientType; part: number }[] {
  const sums = new Map<ClientType, number>();
  for (const { id, runs } of dex ?? []) {
    const cls = JOB_DEX.find((e) => e.id === id)?.cls;
    if (cls !== undefined && runs > 0) {
      const type = typeOfClass(cls);
      sums.set(type, (sums.get(type) ?? 0) + runs);
    }
  }
  const all = [...sums.values()].reduce((a, b) => a + b, 0);
  return [...sums].map(([type, n]) => ({ type, part: n / all })).toSorted((a, b) => b.part - a.part);
}

const percent = (part: number): string => `${Math.round(part * 100)} %`;

function workFact(dex: Snapshot['dex']): Fact[] {
  const [first, second] = workOf(dex);
  if (!first) {
    return [];
  }
  const { name } = CLIENT_TYPES[first.type],
    known = first.part >= KNOWN_FOR || !second;
  return [
    {
      id: 'work',
      icon: 'stats',
      name: 'Known for',
      value: known ? `${name} work` : 'All kinds of work',
      more: known
        ? `${percent(first.part)} of all jobs`
        : `${percent(first.part)} ${name}, ${percent(second.part)} ${CLIENT_TYPES[second.type].name}`,
    },
  ];
}

type Machine = Pick<MachineSummary, 'id' | 'name' | 'kind' | 'incomePerMinute'>;

function busiest(jobs: Story['jobs'], machines: readonly Machine[]): Fact[] {
  const [best] = machines.map((m) => ({ name: m.name, jobs: jobs[m.id] ?? 0 })).toSorted((a, b) => b.jobs - a.jobs);
  return best && best.jobs > 0
    ? [{ id: 'busiest', icon: 'rack', name: 'Busiest machine', value: best.name, more: count(best.jobs, 'job') }]
    : [];
}

/** The story, a line for each thing the game knows of it. A game that is older than its story leaves out what it cannot know. */
export function factsOf(
  { completed, dex, level }: Pick<Snapshot, 'completed' | 'dex' | 'level'>,
  machines: readonly Machine[],
  story: Readonly<Story>,
): Fact[] {
  const whole = story.from === 0,
    income = machines.reduce((sum, m) => sum + m.incomePerMinute, 0),
    minute = `${fmtMoney(income)} in the last minute`;
  return [
    ...(whole
      ? [
          {
            id: 'time',
            icon: 'clock',
            name: 'Your time',
            value: spent(story.seconds),
            more: story.begun === null ? 'at the game' : `since ${date(story.begun)}`,
          } as const,
        ]
      : []),
    ...(story.firstPc === null
      ? []
      : [
          {
            id: 'pc',
            icon: 'power',
            name: 'First PC',
            value: date(story.firstPc),
            more: 'it started for the first time',
          } as const,
        ]),
    {
      id: 'clients',
      icon: 'star',
      name: 'Clients',
      value: count(level.clientBase, 'client'),
      more: `${count(completed, 'job')} done`,
    },
    {
      id: 'money',
      icon: 'dollar',
      name: whole ? 'Earned' : 'Income',
      value: fmtMoney(whole ? story.earned : income),
      more: whole ? minute : 'in the last minute',
    },
    ...busiest(story.jobs, machines),
    ...workFact(dex),
  ];
}

/** "You got 52 % out of this flat", or null when that is not known: a game that reached the goal before the game counted it, and has just loaded. */
export const gotWords = (part: number): string | null =>
  percentOf(part) > 0 ? `You got ${percentOf(part)} % out of this flat` : null;

/** "2 PCs and 9 servers stand in your room. You got 52 % out of this flat." Both are of the moment at which the card opens. */
export function builtWords(machines: readonly Pick<Machine, 'kind'>[], part: number): string {
  const pcs = machines.filter((m) => m.kind === 'pc').length,
    servers = machines.length - pcs,
    who = [pcs > 0 ? count(pcs, 'PC') : '', servers > 0 ? count(servers, 'server') : ''].filter(Boolean).join(' and '),
    stand = machines.length === 1 ? 'stands' : 'stand',
    got = gotWords(part);
  return `${who} ${stand} in your room.${got === null ? '' : ` ${got}.`}`;
}
