// A client order that runs, as a row: where its jobs are, and whether it is on time. Pure: no DOM, no signals.

import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { fmtLeft, nameOf } from '@/features/jobs/ui/window/names';
import type { MachineSummary } from '@/worker/protocol';
import type { OrderSnap } from '../../sim/orders/snapTypes';
import { countOf } from './facts';
import type * as facts from './facts';
import { part } from './rowTypes';
import type * as rowTypes from './rowTypes';

type Said = rowTypes.Row['state'];

/** An order is behind when it is more jobs behind its time than this: as many may be on the machines. */
const BEHIND = 2;

/** The jobs that should be done by now. */
const dueOf = (o: OrderSnap): number => o.count * (1 - o.left / o.duration);
/** The jobs that an order is ahead of its time (below 0: behind). */
const aheadOf = (o: OrderSnap): number => Math.floor(o.done - dueOf(o));
export const isBehind = (o: OrderSnap): boolean => o.done + BEHIND < dueOf(o);

/** Where the jobs of the order are now: how many run, how many wait, and on which machines. */
function jobsOf(o: OrderSnap, machines: readonly MachineSummary[]): { run: number; waits: number; where: string } {
  const on = machines.map((m) => ({
      name: m.name,
      n: m.work.filter((w) => w.at === 'run' && o.keys.includes(w.id)).length,
    })),
    run = on.reduce((sum, { n }) => sum + n, 0),
    waits = o.keys.length - run,
    names = on.filter(({ n }) => n > 0).map(({ n, name }) => `${n} on ${name}`),
    rest = waits > 0 ? `${waits} ${waits === 1 ? 'waits' : 'wait'}.` : 'None waits.';
  return { run, waits, where: names.length > 0 ? `${names.join(', ')}. ${rest}` : rest };
}

function stateOf(o: OrderSnap, machines: readonly MachineSummary[]): Said {
  const [need] = o.missing,
    { run, waits, where } = jobsOf(o, machines);
  if (need !== undefined) {
    return { tone: 'bad', text: `Stopped: it needs ${need}`, cause: 'No machine can do these jobs now.' };
  }
  if (!machines.some((m) => m.powered)) {
    return { tone: 'bad', text: 'Stopped: no machine is on', cause: 'The time runs on.' };
  }
  if (isBehind(o)) {
    return { tone: 'warn', text: `At risk: ${countOf(-aheadOf(o), 'job')} behind`, cause: where };
  }
  if (run > 0) {
    return { tone: 'ok', text: `Working: ${run} ${run === 1 ? 'job runs' : 'jobs run'}`, cause: where };
  }
  return waits > 0
    ? { tone: 'plain', text: 'Waiting for a free place', cause: where }
    : { tone: 'plain', text: 'Waiting for the next job', cause: 'The client sends it.' };
}

function targetOf(o: OrderSnap): facts.Fact {
  const all = `${o.count} jobs in ${fmtLeft(o.duration)}`;
  return o.limit === null
    ? { label: 'Target', text: all, sub: 'No limit for one job', tone: 'plain' }
    : { label: 'Target', text: `Each job runs in ${fmtTicks(o.limit)}`, sub: all, tone: 'plain' };
}

/** What is done, and how much of the time that leaves. */
function paceOf(o: OrderSnap): facts.Fact[] {
  const spent = o.duration - o.left,
    ahead = aheadOf(o),
    each = spent / Math.max(1, o.done),
    tone = isBehind(o) ? 'warn' : 'ok',
    begun = o.done > 0;
  return [
    {
      label: 'Now',
      text: `${o.done} done after ${fmtLeft(spent)}`,
      sub: begun ? `1 more job every ${fmtTicks(each)}` : 'None is done yet',
      tone: begun || tone === 'warn' ? tone : 'plain',
    },
    {
      label: 'Margin',
      text: ahead < 0 ? `${countOf(-ahead, 'job')} behind` : `${countOf(ahead, 'job')} ahead`,
      sub: begun ? `At this pace: done in ${fmtLeft(each * (o.count - o.done))}` : 'No pace yet',
      tone,
    },
  ];
}

const missOf = (o: OrderSnap): facts.Fact => ({
  label: 'If you miss',
  text: `No ${fmtMoney(o.bonus)} bonus`,
  sub: o.limit === null ? 'No fee. Each job still pays.' : 'No fee. A slow job gets half pay.',
  tone: 'plain',
});

export const orderRow = (o: OrderSnap, machines: readonly MachineSummary[]): rowTypes.Row => ({
  key: o.id,
  kind: o.kind,
  title: `${o.count} x ${nameOf(o.kind)}`,
  sub: `${o.client}, client order`,
  state: stateOf(o, machines),
  act: { label: 'Stop', does: 'stop' },
  cures: false,
  got: `${o.done} done`,
  all: `of ${o.count}`,
  progress: part(o.done / o.count),
  left: `${fmtLeft(o.left)} left`,
  facts: [targetOf(o), ...paceOf(o), missOf(o)],
});
