// One piece of advice: a present problem, its cause, and the one thing that the player can do about it now (docs/UI.md "The next step"). Types, and the order. Pure.
import type { Thing } from '@/app/placeChoices';
import type { Alert } from '@/features/board/sim/alerts/types';
import type { SetupThing } from '@/features/os/ui/setup/setupTypes';
import type { MachineSummary, Snapshot, ToSim } from '@/worker/protocol';

/** Where a press leads when the player must choose something there. */
export type Go =
  | { to: 'alert'; alert: Alert }
  | { to: 'whole'; id: string }
  | { to: 'place'; thing: Thing }
  | { to: 'machine' | 'apps'; id: number }
  /** The "Set up" sheet, for a drive or an OS (`id`: its spec). Without a thing the part is bought first, and the sheet opens as it comes. */
  | { to: 'setup'; id: string; thing: SetupThing | null; machine: number }
  | { to: 'parts' | 'room' | 'ports' | 'marketing' };

export interface Fix {
  /** What the button says; the price stands beside it. */
  label: string;
  /** What it costs; absent: it is free. */
  price?: number;
  /** What it does: messages to the sim, or a place to go to. */
  act: { send: readonly ToSim[] } | { go: Go };
  /** What puts it back, and what the line says once it is done. */
  undo?: readonly ToSim[];
  done?: string;
}

/** How bad it is: a machine stands still, it is not ready to earn, it earns less than it could, or it could grow. */
export type Weight = 'stopped' | 'unready' | 'slow' | 'more';

export interface Advice {
  /** The same problem has the same id while its numbers move. */
  id: string;
  weight: Weight;
  /** The part of the business that it holds back, 0 to 1. */
  cost: number;
  /** The machine it is about; null: the business. */
  machine: number | null;
  /** The problem, and its cause with what the fix does. */
  head: string;
  why: string;
  /** Null: nothing helps now but time or money, and `why` says so. */
  fix: Fix | null;
}

/** What the adviser reads. */
export interface Ask {
  s: Snapshot;
  machines: readonly MachineSummary[];
  /** The id of the machine in view: `s` and `alerts` are of it. */
  view: number;
  alerts: readonly Alert[];
}

const WEIGHTS: readonly Weight[] = ['stopped', 'unready', 'slow', 'more'];

/** Free comes before a purchase, and both before a thing to wait for. */
function kindRank({ fix }: Advice): number {
  if (fix === null) {
    return 2;
  }
  return fix.price === undefined ? 0 : 1;
}

/** What comes first, of two problems: lower is first. */
export const classOf = (a: Advice): number => WEIGHTS.indexOf(a.weight) * 3 + kindRank(a);

export const ranked = (list: readonly Advice[]): Advice[] =>
  list.toSorted((a, b) => classOf(a) - classOf(b) || b.cost - a.cost);

/** The word in front of a line of the list. */
export function tagOf(a: Advice): string {
  if (a.weight === 'stopped' || a.weight === 'unready') {
    return a.weight === 'stopped' ? 'Stopped' : 'Not ready';
  }
  return ['Free fix', 'To buy', 'To wait for'][kindRank(a)] ?? '';
}

export const nameOf = ({ machines, view }: Pick<Ask, 'machines' | 'view'>, id: number = view): string =>
  machines.find((m) => m.id === id)?.name ?? 'The PC';

/** The part of the business that one machine is. */
export const shareOf = ({ machines }: Pick<Ask, 'machines'>): number => 1 / Math.max(1, machines.length);
