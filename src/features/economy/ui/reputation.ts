// The reputation read-out: its colour and, when it is low, the reason the simulation gives (`Snapshot.reputationReason`).

import { CLIENT_TYPES } from '../../business/sim/clientTypes';
import { BALANCER } from '../../network/sim/balancer';
import type { Snapshot } from '@/worker/game/game';
import { fmtNum, fmtTicks } from '@/core/ui/logicFormat';

export interface ReputationChip {
  value: string;
  level: '' | 'warn' | 'bad';
  /** Two or three words on what lowered it, empty while it is not low. */
  why: string;
  title: string;
  /** The Jobs window can help: it names what holds the jobs up, with the button to change it. */
  jobs: boolean;
}

/** Under this the read-out warns; under `BAD` clients stay away in number. */
const LOW = 0.9;
const BAD = 0.6;

type Reason = NonNullable<Snapshot['reputationReason']>;

/** The reasons that a better part, or another machine, takes away. */
const JOBS_HELP: ReadonlySet<Reason | null> = new Set<Reason>(['slow', 'waiting', 'full', 'expired']);

const WHY: Record<Reason, { short: string; long: (like: string) => string }> = {
  slow: {
    short: 'too slow',
    long: (like) => `Your last jobs took too long. Clients want the result within ${like} of their arrival.`,
  },
  waiting: {
    short: 'long wait',
    long: (like) => `A client waits too long now. Clients want the result within ${like} of their arrival.`,
  },
  full: { short: 'queue full', long: () => 'Clients found no free place for their job and left.' },
  expired: {
    short: 'cannot run jobs',
    long: () => 'Clients took back jobs that this machine cannot run. The Jobs panel says what each job needs.',
  },
  declined: { short: 'jobs declined', long: () => 'You sent clients away.' },
  contract: { short: 'contract broken', long: () => 'You broke a storage contract.' },
};

/** Who waits, where, and what helps. */
function whoWaits({ reputationWait, level }: Snapshot): string {
  if (!reputationWait) {
    return '';
  }
  const { client, machine, cable } = reputationWait,
    { name } = CLIENT_TYPES[client],
    share =
      level.level >= BALANCER.level ? 'share this type between more machines' : 'send this type to the faster machine';
  const who = ` The longest wait: a ${name} client${machine === null ? '' : ` of ${machine}`}.`;
  return cable === undefined
    ? `${who} You can ${share}, or raise its price so that fewer come.`
    : `${who} The files come slowly through the cable of ${cable}. It needs a faster network card, with the cable in it.`;
}

/** What the reputation read-out shows. */
export function reputationChip(s: Snapshot): ReputationChip {
  const value = fmtNum(s.reputation, 2);
  const demand = `Demand ${fmtNum(s.demandRate * 60, 1)} keys a minute.`;
  if (s.reputation >= LOW) {
    return {
      value,
      level: '',
      why: '',
      title: `Reputation ${value}: from how fast you answer. ${demand}`,
      jobs: false,
    };
  }
  const reason = s.reputationReason ? WHY[s.reputationReason] : null;
  const long = reason ? ` ${reason.long(fmtTicks(s.patience.targetTurnaround))}` : '';
  const jobs = JOBS_HELP.has(s.reputationReason);
  return {
    value,
    level: s.reputation < BAD ? 'bad' : 'warn',
    why: reason?.short ?? 'low',
    title: `Reputation ${value}: low, so fewer clients come.${long}${whoWaits(s)}${jobs ? ' Click to see what holds your jobs up.' : ''} ${demand}`,
    jobs,
  };
}
