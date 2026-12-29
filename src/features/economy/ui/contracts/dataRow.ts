// The data of a client as a row: the true state now, its cause, and the one thing that helps. Pure: no DOM, no signals.

import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { fmtLeft } from '@/features/jobs/ui/window/names';
import type { ContractSnap } from '@/worker/game/types';
import type { MachineSummary } from '@/worker/protocol';
import { missesLeft } from '../../sim/contractFit';
import * as facts from './facts';
import { part } from './rowTypes';
import type * as rowTypes from './rowTypes';

type State = rowTypes.State;

/** A read that ended is still told for so many ticks: a read takes a few only. */
const JUST_NOW = 8;

const machineOf = (c: ContractSnap): number => c.machine ?? 1;

interface Sees {
  c: ContractSnap;
  m: MachineSummary | undefined;
  on: string;
}

const moveAct = (c: ContractSnap): rowTypes.RowAct => ({ label: 'Move', does: 'move', id: c.id });
const visit = ({ c, on }: Sees): rowTypes.RowAct => ({ label: `Go to ${on}`, does: 'visit', machine: machineOf(c) });

/** The machine is off: one press starts it, when it can start. */
const offState = (x: Sees): State => ({
  state: { tone: 'bad', text: `Stopped: ${x.on} is off`, cause: 'No pay until it runs. The data is safe.' },
  act:
    x.m?.cannot === undefined
      ? { label: `Turn on ${x.on}`, does: 'send', send: [{ type: 'powerButton', machine: machineOf(x.c) }] }
      : visit(x),
  cures: true,
});

const stopped = (x: Sees, why: string, cause: string): State => ({
  state: { tone: 'bad', text: `Stopped: ${why}`, cause },
  act: visit(x),
  cures: true,
});

/** Why no read can be served now. */
const CAUSES: Record<NonNullable<ContractSnap['cause']>, (x: Sees) => State> = {
  off: offState,
  starting: (x) => ({
    state: { tone: 'warn', text: `Starting: ${x.on}`, cause: 'It works again when the OS is up.' },
    act: moveAct(x.c),
    cures: false,
  }),
  os: (x) => stopped(x, `${x.on} has no OS`, 'No pay until it has one. The data is safe.'),
  drive: (x) => stopped(x, 'the drive is not ready', `No pay until ${x.on} reads it again.`),
  queue: (x) => ({
    state: { tone: 'warn', text: 'Waiting: the drive is full of reads', cause: 'A new read is missed now.' },
    act: moveAct(x.c),
    cures: true,
  }),
};

function moving({ c, on }: Sees, to: NonNullable<ContractSnap['move']>): State {
  return {
    state: {
      tone: to.wait === null ? 'plain' : 'warn',
      text: `Moving to ${to.on}: ${to.wait === null ? `${fmtTicks(to.left)} left` : 'it waits'}`,
      cause: to.wait === null ? `${on} still serves the reads.` : `${to.wait}. The copy goes on after that.`,
    },
    act: { label: 'Cancel the move', does: 'cancel', id: c.id },
    cures: false,
  };
}

/** One more miss ends it, or the last read came too late: another drive helps. */
function atRisk({ c }: Sees): State | null {
  const last = missesLeft(c) === 0;
  return last || c.late
    ? {
        state: {
          tone: 'warn',
          text: `At risk: ${last ? 'the next miss ends it' : 'the last read was missed'}`,
          cause: last ? `It ends with ${fmtMoney(c.breach)} to pay.` : `It cost ${fmtMoney(c.fee)}.`,
        },
        act: moveAct(c),
        cures: true,
      }
    : null;
}

function calm({ c, on }: Sees): State['state'] {
  if (c.readLeft !== null) {
    return { tone: 'ok', text: `Working: ${on} sends a file`, cause: `${fmtTicks(c.readLeft)} to go on this read` };
  }
  return c.readAgo !== null && c.readAgo <= JUST_NOW
    ? { tone: 'ok', text: `Working: ${on} sent a file`, cause: `It took ${fmtTicks(c.lastRead ?? 0)}` }
    : { tone: 'plain', text: 'Ready', cause: `Data held and paid. Next read in ${fmtTicks(c.nextRead)}.` };
}

function stateOf(x: Sees): State {
  const { c } = x;
  if (c.health === 'lost') {
    return stopped(x, 'the data is lost', `It ends now, with ${fmtMoney(c.penalty)} to pay.`);
  }
  if (c.cause !== null) {
    return CAUSES[c.cause](x);
  }
  return c.move ? moving(x, c.move) : (atRisk(x) ?? { state: calm(x), act: moveAct(c), cures: false });
}

function nowOf(c: ContractSnap): facts.Fact {
  const missed = `${c.missed === 0 ? 'none' : c.missed} missed`,
    sub = `${c.served} served, ${missed}`;
  if (c.late) {
    return { label: 'Now', text: 'Last read missed', sub, tone: 'bad' };
  }
  if (c.lastRead !== null) {
    return { label: 'Now', text: `Last read took ${fmtTicks(c.lastRead)}`, sub, tone: 'ok' };
  }
  // (a contract of an older save has served some: the time of its last read is not known)
  return c.served > 0
    ? { label: 'Now', text: `${c.served} served`, sub: missed, tone: 'plain' }
    : { label: 'Now', text: 'No read yet', sub: `The first in ${fmtTicks(c.nextRead)}`, tone: 'plain' };
}

export function dataRow(c: ContractSnap, machines: readonly MachineSummary[]): rowTypes.Row {
  const m = machines.find((x) => x.id === machineOf(c)),
    on = m?.name ?? 'the PC';
  return {
    key: `data-${c.id}`,
    kind: c.kind,
    title: c.name,
    sub: `${c.client}, ${facts.kib(c.bytes)} on ${on}, ${c.drive}${c.mirrored ? ', mirrored' : ''}`,
    ...stateOf({ c, m, on }),
    got: fmtMoney(c.earned),
    all: `of ${fmtMoney(c.rate * c.duration)}`,
    progress: part(1 - c.left / Math.max(1, c.duration)),
    left: `${fmtLeft(c.left)} left`,
    facts: [facts.targetOf(c), nowOf(c), facts.marginOf(c, c.missed), facts.missOf(c)],
  };
}
