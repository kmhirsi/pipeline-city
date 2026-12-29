// The load balancer in words, for its card on the Apps tab (`os/ui/apps`) and its strip in the Traffic window (BalancerStrip.tsx). Pure.

import { drainWord } from '@/core/ui/logicMachine';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { MachineSummary } from '@/worker/protocol';
import type * as rackNet from '../sim/rackNetTypes';

export const HOW = [
  { how: 'fewest', name: 'Least busy', text: 'A client goes to the machine that ends the job first' },
  { how: 'turn', name: 'In turn', text: 'Each machine gets one client after the other, a busy one too' },
] as const;

/** The machine that the strip proposes for the program: where it is, else the first that can run it, a server before a PC. */
export function proposed(b: rackNet.SnapBalancer, machines: readonly MachineSummary[]): number {
  const can = machines.filter((m) => b.blocks[m.id] === undefined);
  return b.machine ?? can.find((m) => m.kind === 'server')?.id ?? can[0]?.id ?? machines[0]?.id ?? 1;
}

const named = (machines: readonly MachineSummary[], id: number): string =>
  machines.find((m) => m.id === id)?.name ?? 'a machine';

const STARTS: ReadonlySet<MachineSummary['phase']> = new Set(['posting', 'mounting', 'booting-os']);

/** A machine on its way up: its clients come back without the player. */
export const comesUp = (m: MachineSummary): boolean => STARTS.has(m.phase);

export interface Line {
  /** The state in a word or two. */
  word: string;
  text: string;
  tone: 'ok' | '' | 'warn';
}

const MEANWHILE = 'The router shares the clients in turn meanwhile.';

/** Why it does nothing now, or null while it works. */
function stopped(b: rackNet.SnapBalancer, machines: readonly MachineSummary[]): Line | null {
  if (b.machine === null) {
    return { word: 'Not installed.', text: 'It gives each client to the machine that ends the job first.', tone: '' };
  }
  if (b.off) {
    return { word: 'Off.', text: 'The router shares the clients in turn.', tone: '' };
  }
  if (b.live) {
    return null;
  }
  const host = named(machines, b.machine),
    { [b.machine]: block } = b.blocks;
  if (block !== undefined) {
    return { word: 'Stopped.', text: `${host} ${block}. ${MEANWHILE}`, tone: 'warn' };
  }
  return machines.some((m) => m.id === b.machine && comesUp(m))
    ? { word: 'Starting.', text: `${host} starts. ${MEANWHILE}`, tone: '' }
    : { word: 'Stopped.', text: `${host} is not on the network. ${MEANWHILE}`, tone: 'warn' };
}

/** What the program does now, or why it does nothing. `hand`: the player splits the types by hand. */
export function balancerLine(b: rackNet.SnapBalancer, machines: readonly MachineSummary[], hand: boolean): Line {
  const why = stopped(b, machines);
  if (why) {
    return why;
  }
  if (hand && Object.keys(b.groups).length === 0) {
    return {
      word: 'No work.',
      text: 'You split the clients by hand. Mark two machines or more for a type and they share it.',
      tone: '',
    };
  }
  if (b.open >= b.most) {
    return {
      word: 'Full.',
      text: `It follows ${b.most} jobs. The router shares the other clients in turn.`,
      tone: 'warn',
    };
  }
  const sent = Object.entries(b.minute.sent),
    all = sent.reduce((n, [, jobs]) => n + jobs, 0);
  if (all === 0) {
    return { word: 'Working.', text: 'No new client in the last minute.', tone: 'ok' };
  }
  const to = sent.map(([id, jobs]) => `${jobs} to ${named(machines, Number(id))}`);
  return {
    word: 'Working.',
    text: `Last minute: ${all} ${all === 1 ? 'client' : 'clients'}${to.length > 3 ? ` to ${to.length} machines` : `, ${to.join(', ')}`}.`,
    tone: 'ok',
  };
}

/** What the player had from it in the last minute, beside a sharing in turn; empty when there is nothing to say. */
export function gainLine({ minute: { sooner, saved } }: rackNet.SnapBalancer): string {
  const wait = Math.round(sooner),
    time = wait < 1 ? [] : [`A client waits about ${wait} s less than in turn.`],
    jobs =
      saved === 0 ? [] : [`${saved} waiting ${saved === 1 ? 'job' : 'jobs'} of a stopped machine went to the others.`];
  return [...time, ...jobs].join(' ');
}

/** What it takes from its machine. */
export const costLine = (b: rackNet.SnapBalancer): string =>
  `Uses ${b.ramBytes / 1024}K of memory and ${Math.round(b.share * 100)}% of the processor.`;

/** The jobs on each machine, and the part of its places that they fill. */
export const openJobs = (
  b: rackNet.SnapBalancer,
  machines: readonly MachineSummary[],
): { id: number; name: string; jobs: number; full: number; note: string }[] =>
  machines.map((m) => {
    const jobs = m.work.length,
      out = b.out.includes(m.id) ? 'left out' : '';
    return {
      id: m.id,
      name: m.name,
      jobs,
      full: jobs === 0 ? 0 : jobs / (jobs + m.freePlaces),
      note: drainWord(m) === null ? out : 'takes no clients',
    };
  });

export interface Move {
  label: string;
  /** Why not, or what else happens. */
  note: string;
  can: boolean;
  /** What the shop has for a machine that cannot run it. */
  need?: PickerKind;
}

/** The button that puts the program on the picked machine; null while it is there. */
export function moveTo(b: rackNet.SnapBalancer, { m, money }: { m: MachineSummary; money: number }): Move | null {
  if (b.machine === m.id) {
    return null;
  }
  const block = b.blocks[m.id],
    price = b.owned ? 0 : b.price;
  let label = b.machine === null ? 'Install it' : 'Move it';
  if (price > 0) {
    label = `Buy for $${price.toLocaleString('en-US')}`;
  }
  if (block !== undefined) {
    return { label, note: `${m.name} ${block}.`, can: false, need: block.startsWith('needs OS') ? 'os' : 'ram' };
  }
  return { label, note: m.powered ? `This restarts ${m.name}.` : '', can: money >= price };
}
