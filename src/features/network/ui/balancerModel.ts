// The load balancer's strip over the port table in words (BalancerStrip.tsx draws it). Pure.

import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { MachineSummary } from '@/worker/protocol';
import type * as rackNet from '../sim/rackNetTypes';

export const HOW = [
  { how: 'fewest', name: 'Fewest open', text: 'A client goes to the machine with the fewest open connections' },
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

/** What the program does now, or why the clients of the groups cannot come in. */
export function balancerLine(
  b: rackNet.SnapBalancer,
  machines: readonly MachineSummary[],
): { text: string; tone: '' | 'warn' | 'bad' } {
  if (b.machine === null) {
    return { text: 'A program that takes the clients of a type and passes them on to several machines.', tone: '' };
  }
  if (!b.live) {
    if (machines.some((m) => m.id === b.machine && comesUp(m))) {
      return { text: `${named(machines, b.machine)} starts: its clients come in when its OS runs.`, tone: 'warn' };
    }
    return {
      text: `${named(machines, b.machine)} is not on the network: no client of a shared type comes in.`,
      tone: 'bad',
    };
  }
  if (Object.keys(b.groups).length === 0) {
    return { text: 'Now click more than one machine for a type of client: they share it.', tone: '' };
  }
  if (b.open >= b.most) {
    return { text: `All ${b.most} connections are open: more clients wait outside.`, tone: 'warn' };
  }
  return {
    text: `${b.open} of ${b.most} connections open. It takes ${Math.round(b.share * 100)}% of the processor of ${named(machines, b.machine)}.`,
    tone: '',
  };
}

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
  return { label, note: m.powered ? `${m.name} starts again.` : '', can: money >= price };
}
