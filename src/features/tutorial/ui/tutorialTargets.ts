// What a tutorial step lights up in the world (see tutorial.ts). Pure.

import { invOf } from './tutorialQueries';
import type { Dragging } from '@/app/interaction';
import type { Snapshot } from '@/worker/game/game';
import { levelBar } from '../../economy/ui/progress/levelui';
import { nextKey } from '../../jobs/ui/nextKey';

/** The inventory button (bottom bar). A UI-only id: the renderer ignores it, the bar pulses the button. */
export const INVENTORY_ID = 'inventory';

type Targets = (s: Snapshot) => string[];

/** A part swap is queued behind a running job, or the machine is off for it: the player has done their bit, so point at the work instead of the shelf. */
export const whileSwapQueued =
  (targets: Targets): Targets =>
  (s) =>
    s.pendingSwaps.length > 0 || s.startsIn !== undefined ? ['monitor'] : targets(s);

/** Nothing is lit while the player cannot pay for the thing the step asks them to buy: the grey line (`stepProblem.ts`) says how much is missing. */
export const whenAffordable =
  (id: string | ((s: Snapshot) => string | null), targets: Targets): Targets =>
  (s) => {
    const sid = typeof id === 'string' ? id : id(s);
    const p = sid === null ? undefined : s.purchases.find((x) => x.id === sid);
    return p && !p.affordable ? [] : targets(s);
  };

/**
 * Plugging a key: light the heap's next key (`nextKey`: the one a click on the heap takes) until the player takes hold of it (a click plugs
 * it by itself), then only the port it goes into. Never both at once: that reads as two things to do.
 */
export const plugTarget = (s: Snapshot, drag: Dragging | null | undefined): string[] => {
  if (drag?.kind === 'key') {
    return ['usb'];
  }
  const key = nextKey(s.tray);
  if (key) {
    return [`key:${key.id}`];
  }
  return s.plugged ? [] : ['tray'];
};

/** Inventory items of a kind plus the free slots they fit. */
export const installTargets =
  (kind: string): Targets =>
  (s) => {
    const items = invOf(s, kind);
    return [...items.map((i) => `inv:${i.id}`), ...items.flatMap((i) => i.freeSlots)];
  };

/** The same with one place only, the first free one: the ones behind it are out of sight (the second bay of a drive cage). */
export const installFirst =
  (kind: string): Targets =>
  (s) => {
    const items = invOf(s, kind);
    return [...items.map((i) => `inv:${i.id}`), ...(items[0]?.freeSlots.slice(0, 1) ?? [])];
  };

/** Items to drag out of the inventory, the free slots they fit and the fitted parts they replace. */
export const swapTargets = (items: Snapshot['inventory']): string[] =>
  items.flatMap((i) => [`inv:${i.id}`, ...i.freeSlots, ...i.swapSlots]);

export const levelMeter = (s: Snapshot): { pct: number; label: string } => {
  const m = levelBar(s);
  return { pct: m.pct, label: m.label };
};

/** How many of the next level's unlocks the goal line names. */
const GOAL_NAMES = 3;

/** What to aim for now: the next level, how many more clients it takes and what it opens. The numbers are those of the HUD's bar (`levelBar`). */
export const nextGoal = (s: Snapshot): string => {
  const { level, next, clientBase, upcoming } = s.level;
  const row = upcoming[level];
  if (next === null || !row) {
    return 'You are at the top level: every part is open to you.';
  }
  const left = Math.max(1, Math.ceil(next - clientBase - 1e-9));
  const names = row.unlocks.filter((u) => !u.planned).map((u) => u.name.replace(/ \(.*$/u, ''));
  const rest = names.length - GOAL_NAMES;
  const more = rest > 0 ? ` and ${rest} more` : '';
  const opens = names.length > 0 ? ` It opens ${names.slice(0, GOAL_NAMES).join(', ')}${more}.` : '';
  return `Next goal: Level ${row.level}, ${row.name}. ${left} more ${left === 1 ? 'client' : 'clients'} to go.${opens}`;
};
