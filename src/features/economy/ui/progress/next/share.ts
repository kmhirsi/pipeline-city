// Work that waits beside a machine with time: the router shares it, for nothing (docs/UI.md "The next step"). Pure.
import { CLIENT_TYPES } from '@/features/business/sim/clientTypes';
import type { IdleWork } from '@/features/network/sim/split';
import type { Snapshot } from '@/worker/protocol';
import { nameOf } from './advice';
import type * as advice from './advice';

type Ask = advice.Ask;
type Advice = advice.Advice;
type Machine = Ask['machines'][number];

const minutes = (ticks: number): string => {
  const n = Math.max(1, Math.round(ticks / 60));
  return `${n} ${n === 1 ? 'minute' : 'minutes'}`;
};

/** The router shares all clients in one press, and the split of the player waits for him. */
const shareFix = ({ machines }: Ask): advice.Fix => ({
  label: 'Share the jobs',
  act: { send: [{ type: 'setSharing', on: true }] },
  undo: [{ type: 'setSharing', on: false }],
  done:
    machines.length === 2
      ? `${machines.map((m) => m.name).join(' and ')} share the jobs`
      : 'All machines share the jobs',
});

const problem = (a: Ask, x: Pick<Advice, 'cost' | 'head' | 'why'>): Advice => ({
  id: 'share',
  weight: 'slow',
  machine: null,
  ...x,
  fix: shareFix(a),
});

/** The reputation is low for work that takes too long. */
export const clientsWait = ({ reputationReason: why }: Snapshot): boolean => why === 'waiting' || why === 'slow';

/** Jobs wait at one machine, and another one can do them now. */
function idleOf(a: Ask, { from, to, jobs, ticks }: IdleWork): Advice {
  const other = nameOf(a, to),
    at = from === null ? 'at the router' : `at ${nameOf(a, from)}`;
  return problem(a, {
    cost: 0.9,
    head: `${jobs === 1 ? 'A job waits' : 'Jobs wait'} ${at}, and ${other} has time`,
    why:
      jobs === 1
        ? `It has waited for ${minutes(ticks)}. ${other} can do it.`
        : `${jobs} jobs wait, the first for ${minutes(ticks)}. ${other} can do them.`,
  });
}

/** Clients go to a machine that cannot serve them, and another one can. */
function wrongOf(a: Ask, up: readonly Machine[]): Advice | null {
  const all = up.flatMap((m) => m.clients.filter((c) => m.lacks[c] !== undefined).map((client) => ({ client, m }))),
    miss = all.find(({ client }) => up.some((m) => m.lacks[client] === undefined));
  return miss
    ? problem(a, {
        cost: 0.5,
        head: `${miss.m.name} cannot do the ${CLIENT_TYPES[miss.client].name} jobs that it gets`,
        why: 'Another machine has the part for them.',
      })
    : null;
}

/** The clients wait too long at one machine, while another one that could serve some of them has less than half of its work. */
function unevenOf(a: Ask, up: readonly Machine[]): Advice | null {
  if (!clientsWait(a.s)) {
    return null;
  }
  const [busy] = up.filter((m) => m.work.length > 0).toSorted((x, y) => y.work.length - x.work.length),
    free = up.find(
      (m) =>
        busy !== undefined &&
        busy.work.length >= m.work.length * 2 + 1 &&
        busy.clients.some((c) => m.lacks[c] === undefined),
    );
  return busy && free
    ? problem(a, {
        cost: 0.8,
        head: `${busy.name} has most of the work, and ${free.name} has time`,
        why: 'Your clients wait too long. All machines together answer them sooner.',
      })
    : null;
}

/** The split by hand leaves a machine with time beside one with a line, or sends clients to a machine that cannot serve them. */
export function share(a: Ask): Advice[] {
  const { sharing, net } = a.s;
  if (sharing?.mode !== 'hand' || net.router === null) {
    return [];
  }
  const up = a.machines.filter((m) => m.offline === null && m.drain === undefined),
    one = sharing.idle ? idleOf(a, sharing.idle) : (wrongOf(a, up) ?? unevenOf(a, up));
  return one ? [one] : [];
}
