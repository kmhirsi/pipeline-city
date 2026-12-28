// The next step as the player reads it: worked out once a second of game time, and it does not jump. A new piece of advice stands for a while before it takes the
// place of the one that shows; trouble, and a thing the player did (bought, fitted, went to another machine), change it at once.

import { effect, signal } from '@preact/signals';
import { inView, machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { nextSpeaks } from '@/core/ui/state';
import { machineAlerts } from '@/features/board/sim/alerts/alerts';
import { pendingUpgrade } from '@/features/tutorial/ui/tutorialQueries';
import type { Snapshot } from '@/worker/protocol';
import { nextStep } from './nextStep';
import type * as steps from './nextStep';

/** Ticks that a new piece of advice must stand. */
const STAND = 15;

export interface Shown {
  step: steps.NextStep | null;
  /** The advice that wants to come next, and since when. */
  wait: { id: string; since: number } | null;
  /** What the player has done so far. */
  deeds: string;
}

export const NOTHING: Shown = { step: null, wait: null, deeds: '' };

const idOf = (step: steps.NextStep | null): string => step?.id ?? '';

/** What shows now, from what showed and the advice of this moment. */
export function settle(
  was: Shown,
  step: steps.NextStep | null,
  { tick, deeds }: { tick: number; deeds: string },
): Shown {
  const id = idOf(step),
    same = id === idOf(was.step),
    since = was.wait?.id === id ? was.wait.since : tick;
  if (same || step?.urgent === true || deeds !== was.deeds || tick < since || tick - since >= STAND) {
    return { step, wait: null, deeds };
  }
  return { ...was, wait: { id, since } };
}

/** The line under the level bar. */
export const nextNow = signal<steps.NextStep | null>(null);

const deedsOf = (s: Snapshot, machines: number): string =>
  [s.level.level, s.devices.length, s.inventory.length, s.os?.spec, s.powered, machines, inView.peek()].join('|');

let shown = NOTHING;
let last = '';

effect(() => {
  const s = snapshot.value,
    { machines } = machinesView.value;
  if (s === null || s.sandbox) {
    shown = NOTHING;
    last = '';
    nextNow.value = null;
    return;
  }
  const deeds = deedsOf(s, machines.length),
    key = `${Math.floor(s.baseTick)}|${deeds}`;
  if (key === last) {
    return;
  }
  last = key;
  const shelf = s.inventory.find((i) => i.installable && pendingUpgrade(s, i)),
    step = nextStep({ s, machines, alerts: machineAlerts(s), shelf });
  shown = settle(shown, step, { tick: s.baseTick, deeds });
  nextNow.value = shown.step;
});
effect(() => {
  nextSpeaks.value = nextNow.value !== null;
});
