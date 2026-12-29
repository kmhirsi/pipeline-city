// A machine that takes no clients (`sim/drain.ts`), in words: for its card on the Apps tab, the Machine drawer and the Traffic window. Pure.

import type { MachineSummary } from '@/worker/protocol';

export interface DrainSay {
  /** What the button does, and its longer text. */
  button: string;
  title: string;
  /** What it does now. */
  word: string;
  text: string;
  tone: 'ok' | '' | 'warn';
}

const jobs = (n: number): string => `${n} ${n === 1 ? 'job' : 'jobs'}`;

const START = {
  button: 'Take no clients',
  title: 'No new client comes, and the jobs that are here end. Then you can change a part with no lost job.',
} as const;
const STOP = { button: 'Take clients again', title: 'New clients come to this machine again.' } as const;

/** Who has its clients while it takes none. */
function elsewhere(m: MachineSummary, machines: readonly MachineSummary[]): string {
  const others = machines.filter((x) => x.id !== m.id && x.offline === null && x.drain === undefined);
  return others.length > 0
    ? 'The other machines take its clients.'
    : 'No other machine takes clients now: new clients wait until one does.';
}

export function drainSay(m: MachineSummary, machines: readonly MachineSummary[]): DrainSay {
  if (m.drain === undefined) {
    return { ...START, word: 'Takes clients.', text: '', tone: '' };
  }
  const { left } = m.drain,
    who = elsewhere(m, machines);
  if (left === 0) {
    return { ...STOP, word: 'Empty: safe to switch off.', text: who, tone: 'ok' };
  }
  return m.powered
    ? { ...STOP, word: `Finishing ${jobs(left)}.`, text: who, tone: '' }
    : {
        ...STOP,
        word: `Off with ${jobs(left)} on its drive.`,
        text: 'They go on when it starts, and it takes clients again then.',
        tone: 'warn',
      };
}
