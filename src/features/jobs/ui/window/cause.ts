// Why jobs wait, in one sentence, and the one thing to do about it. Pure: it reads the way of the jobs (`way.ts`), the counters of the last runs and the link.
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { STARTS } from '@/features/board/sim/alerts/facts';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import { SLOTS_BUSY } from '@/features/network/sim/line';
import * as joblog from '../../sim/joblog';
import { recentOf, seen } from './way';
import type * as way from './way';

/** Where the button leads: a page of the shop, a thing of the room, the network tab, or the history. */
type Goal = { to: 'shop'; kind: PickerKind } | { to: 'room'; at: 'tray' | 'case' } | { to: 'network' | 'past' };

export interface Cause {
  head: string;
  text: string;
  label: string;
  goal: Goal;
  /** The machine that it is about; null: the one in view. */
  machine: number | null;
}

/** Whether the shop has a better part: `now`, from the level of that number, or never. */
export type Next = 'now' | 'never' | number;

interface Ask extends way.Scope {
  w: way.Way;
  /** The better parts of this kind for the machine in view. */
  next: (kind: PickerKind) => Next;
}

type Fix = Pick<Cause, 'text' | 'label'> & { kind: PickerKind };

const FASTER: Fix = { text: 'A faster CPU makes each job shorter.', label: 'Get a faster CPU', kind: 'cpu' };
/** What the counters of the runs say, and the part that helps. */
const FIX: Partial<Record<joblog.VerdictKind, Fix>> = {
  memory: { text: 'The CPU often waits for the memory.', label: 'Get faster memory', kind: 'ram' },
  branch: { text: 'The CPU often guesses wrong and does work again.', label: 'Get a better CPU', kind: 'cpu' },
  deps: { text: 'The CPU often waits for its own last result.', label: 'Get a better CPU', kind: 'cpu' },
  port: { text: 'The CPU often waits for its path to the memory.', label: 'Get a better CPU', kind: 'cpu' },
  paging: { text: 'The OS spends much time on memory pages.', label: 'Get a better OS', kind: 'os' },
  card: { text: 'The graphics card does the work.', label: 'Get a faster card', kind: 'gpu' },
  compute: { text: 'The CPU is busy all the time.', label: 'Get a faster CPU', kind: 'cpu' },
};
/** The causes that say more than "too many jobs for this CPU". */
const TELLING = new Set<joblog.VerdictKind>(['memory', 'paging', 'card']);

/** A part that a job needs and no machine has (`KeySnap.missing`). */
const NEEDS: readonly [RegExp, PickerKind][] = [
  [/NPU/u, 'npu'],
  [/GPU/u, 'gpu'],
  [/TPM/u, 'tpm'],
  [/CPU/u, 'cpu'],
  [/RAM/u, 'ram'],
  [/plan/u, 'isp'],
  [/OS/u, 'os'],
  [/drive|SSD/u, 'storage'],
];

/** The run alone, as a job that nobody waited for: the reading then speaks of the machine and not of the line. */
function runAlone(e: joblog.JobLogEntry): joblog.JobLogEntry {
  const start = e.ran ?? e.start;
  return { ...e, arrival: start, start, ran: start, end: e.finish };
}

/** The machine that has the most jobs in this step; null with one machine. */
function busiest(a: Ask): MachineSummary | null {
  const at = a.w.slow === 'run' ? 'run' : 'line',
    count = (m: MachineSummary): number => m.work.filter((x) => x.at === at).length;
  return a.machines.length < 2 ? null : (seen(a).toSorted((x, y) => count(y) - count(x))[0] ?? null);
}

const verdictOf = (a: Ask, machine: number | null): joblog.VerdictKind => {
  const runs = recentOf(a).filter((e) => machine === null || (e.machine ?? 1) === machine);
  return joblog.aggregate(runs.map((e) => runAlone(e))).verdict.kind;
};

const shop = (fix: Fix, head: string, machine: number | null): Cause => ({
  head,
  text: fix.text,
  label: fix.label,
  goal: { to: 'shop', kind: fix.kind },
  machine,
});

/** The best part that helps the CPU: the one the counters ask for, else a CPU, else a look at the times. */
function speedUp(a: Ask, head: string, say?: string): Cause {
  const at = busiest(a)?.id ?? null,
    kind = verdictOf(a, at),
    fix = FIX[kind] ?? FASTER,
    text = say !== undefined && !TELLING.has(kind) ? say : fix.text;
  // (the shop's list is known for the machine in view alone: for another one the button opens its page)
  const pick = [fix, FASTER].find((f) => at !== null || a.next(f.kind) === 'now');
  if (pick) {
    return shop({ ...pick, text }, head, at);
  }
  const level = a.next('cpu'),
    later = typeof level === 'number' ? ` A new CPU comes at level ${level}.` : '';
  return { head, text: `${text}${later}`, label: 'See where time goes', goal: { to: 'past' }, machine: null };
}

const tooMany = (a: Ask): string => {
  const n = seen(a).reduce((sum, m) => sum + (m.powered ? m.atOnce : 0), 0);
  if (n < 2) {
    return 'Jobs come faster than the CPU can run them.';
  }
  return a.w.freePlaces === 0 || a.w.run.length >= n ? `${n} jobs at once are not enough.` : FASTER.text;
};

/** Jobs that no machine can run: when they are half of the ones at the door, or when the line has room for the others, they are the news. */
function cannotRun(a: Ask): Cause | null {
  const all = [...a.s.net.offers, ...a.s.tray],
    stuck = all.filter((k) => !k.runnable);
  if (stuck.length === 0 || (stuck.length * 2 < all.length && a.w.freePlaces === 0)) {
    return null;
  }
  const need = stuck[0]?.missing[0] ?? '',
    kind = NEEDS.find(([word]) => word.test(need))?.[1],
    head = stuck.length === 1 ? 'One job cannot run here.' : `${stuck.length} jobs cannot run here.`,
    text =
      need === ''
        ? 'They need a part that you do not have.'
        : `${stuck.length === 1 ? 'It needs' : 'They need'} ${need}.`;
  return kind === undefined
    ? { head, text, label: 'Open the network', goal: { to: 'network' }, machine: null }
    : shop({ text, label: 'Find it in the shop', kind }, head, null);
}

/** Keys lie on the desk and the PC has room for one: the player puts them in by hand. */
function putKeyIn({ s, w }: Ask): Cause | null {
  const n = s.tray.length,
    // (the OS works on the key in the port: no other key goes in, though the line has places)
    busy = s.plugged !== null || (w.hasLine ? w.freePlaces === 0 : w.run.length + w.out > 0);
  return n === 0 || s.net.offers.length > 0 || busy
    ? null
    : {
        head: n === 1 ? 'One key waits on the desk.' : `${n} keys wait on the desk.`,
        text: 'Put one into the PC to run it.',
        label: 'Go to the desk',
        goal: { to: 'room', at: 'tray' },
        machine: null,
      };
}

/** A PC with no OS runs the key in its port and nothing else. */
function oneKey(a: Ask): Cause {
  const n = a.w.door.length,
    head = n === 1 ? 'One key waits on the desk.' : `${n} keys wait on the desk.`;
  const text = 'The PC takes one key at a time.',
    said = n > 0 ? head : 'Keys wait long on the desk.';
  return a.next('os') === 'now'
    ? shop({ text: `${text} An OS puts jobs in a line.`, label: 'Get an OS', kind: 'os' }, said, null)
    : speedUp(a, said, text);
}

const LIMIT: Record<NonNullable<Snapshot['net']['bandwidth']['binding']>, Fix> = {
  port: { text: 'The network port sets the speed.', label: 'Get a network card', kind: 'nic' },
  uplink: { text: 'The cable from the rack sets the speed.', label: 'Get a faster router', kind: 'router' },
  router: { text: 'The router sets the speed.', label: 'Get a faster router', kind: 'router' },
  isp: { text: 'The internet plan sets the speed.', label: 'Get a faster plan', kind: 'isp' },
  disk: { text: 'The drive sets the speed.', label: 'Get a faster drive', kind: 'storage' },
};

/** All machines share the clients that the router and the plan let in at a time: they have room, and the line has none. */
function sharedLine({ s: { net }, w, next }: Ask, head: string): Cause | null {
  if (net.state !== 'saturated' || net.reason !== SLOTS_BUSY || w.freePlaces === 0) {
    return null;
  }
  const isPlan = (net.isp?.clients ?? 0) <= (net.router?.clients ?? 0),
    kind = isPlan ? 'isp' : 'router',
    text = `The ${isPlan ? 'internet plan' : 'router'} lets in ${net.bandwidth.clients} at a time.`;
  return next(kind) === 'never' ? null : shop({ ...LIMIT[kind], text }, head, null);
}

/** The network is what holds the jobs up: it is down, all its downloads are taken, or most of the line still comes in. */
function network(a: Ask, head: string): Cause | null {
  const { s, w, only, machines } = a,
    { net } = s,
    down = net.transfers.filter((t) => t.dir === 'down').length;
  if (machines.length > 1 && only === null) {
    return sharedLine(a, head);
  }
  if (net.reason !== null && (net.state === 'down' || net.state === 'no-cable' || net.state === 'no-device')) {
    return {
      head: 'The network is down.',
      text: `${net.reason.charAt(0).toUpperCase()}${net.reason.slice(1)}.`,
      label: 'Open the network',
      goal: { to: 'network' },
      machine: only,
    };
  }
  if (w.freePlaces === 0 || down === 0) {
    return null;
  }
  const { binding } = net.bandwidth;
  if (down * 2 > w.line.length && binding !== null && w.slow === 'line') {
    return shop(LIMIT[binding], 'Downloads take long.', only);
  }
  if (w.slow !== 'door' || down < net.bandwidth.clients) {
    return null;
  }
  const isp = (net.isp?.clients ?? 0) <= (net.router?.clients ?? 0),
    fix = isp ? LIMIT.isp : LIMIT.router;
  return shop(
    { ...fix, text: `The ${isp ? 'internet plan' : 'router'} lets in ${net.bandwidth.clients} at a time.` },
    head,
    only,
  );
}

/** What stopped a machine, if something did. */
const why = (m: MachineSummary): string | undefined =>
  m.warnings.find((x) => x.kind === 'power' || x.kind === 'post' || x.kind === 'fault')?.text;

const runs = (m: MachineSummary): boolean => m.powered && why(m) === undefined;

/** Every machine that is shown does nothing, or one of them does nothing and holds jobs: it is off or it stopped. */
function stopped(a: Ask): Cause | null {
  const all = seen(a),
    holds = all.filter((m) => !runs(m) && m.work.length > 0).toSorted((x, y) => y.work.length - x.work.length),
    list = all.some((m) => runs(m)) ? holds.slice(0, 1) : all;
  if (list.length === 0) {
    return null;
  }
  const [m] = list,
    name = list.length === 1 && m ? m.name : 'Every machine',
    waits = all.length > 1 && list.length === 1 ? 'Its jobs wait until it is on.' : 'No job runs until it is on.',
    reason = list.map((x) => why(x)).find((x) => x !== undefined);
  return {
    head: `${name} is ${list.some((x) => x.powered) ? 'stopped' : 'off'}.`,
    text: reason === undefined ? waits : `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`,
    label: 'Go to the machine',
    goal: { to: 'room', at: 'case' },
    machine: a.machines.length > 1 && m ? m.id : null,
  };
}

/** The machine that it is about starts: its jobs wait for that alone, and there is nothing to do. */
const starts = ({ s, machines, only }: Ask): boolean =>
  (machines.length < 2 || only !== null) && s.net.reason === STARTS;

/** What holds the jobs up and what to do. Null: no job waits, or nothing is known yet. */
export function causeOf(a: Ask): Cause | null {
  const { w } = a,
    dead = w.door.length + w.line.length > 0 ? stopped(a) : null;
  if (dead !== null || w.slow === null || starts(a)) {
    return dead;
  }
  const at = busiest(a),
    of = at === null ? '' : ` of ${at.name}`;
  if (w.slow === 'run') {
    return speedUp(a, `Running takes the longest${at === null ? '' : ` on ${at.name}`}.`);
  }
  if (w.slow === 'line') {
    const head =
      w.freePlaces === 0 && w.line.length > 0 ? `The line${of} is full.` : `Jobs wait long in the line${of}.`;
    return network(a, head) ?? speedUp(a, head, tooMany(a));
  }
  const head = 'Clients wait too long at the door.';
  const held = cannotRun(a) ?? putKeyIn(a);
  return held ?? (w.hasLine ? (network(a, head) ?? speedUp(a, head, tooMany(a))) : oneKey(a));
}
