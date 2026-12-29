// The advice as every screen reads it: worked out twice a second at the most, at any speed of the game, and it does not jump (`steady.ts`). The line under the level
// bar, the Jobs window and the Machine window all show this list, so they cannot disagree.

import { computed, effect, signal } from '@preact/signals';
import { inView, machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { nextSpeaks, tutorial } from '@/core/ui/state';
import { machineAlerts } from '@/features/board/sim/alerts/alerts';
import { shownGuide, shownOffer, shownStep } from '@/features/tutorial/ui/shownStep';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { adviceFor } from './adviser';
import type { Advice } from './advice';
import * as steady from './steady';

/** Between two readings (ms). The advice costs about a millisecond, and a snapshot comes up to twelve times a second. */
const EVERY_MS = 500;
/** How long a piece of advice that the player took back stays away (ticks: ten minutes of game time). */
const AWAY_TICKS = 600;

/** What the player did that can change the advice at once. */
const deedsOf = (s: Snapshot, machines: readonly MachineSummary[]): string =>
  [
    s.level.level,
    s.devices.map((d) => d.id).join(' '),
    s.inventory.length,
    s.pendingSwaps.length,
    s.os?.spec,
    s.powered,
    s.sharing?.mode,
    s.cables.filter((c) => c.connected).length,
    machines.map((m) => m.drain !== undefined).join(' '),
    inView.peek(),
  ].join('|');

const all = signal<readonly Advice[]>([]);
let now = steady.NOTHING;
let last = { at: 0, tick: 0 };
const undone = new Map<string, number>();

/** The player took the fix back: the same advice does not come again at once. */
export function takenBack(id: string): void {
  undone.set(id, snapshot.peek()?.baseTick ?? 0);
  all.value = all.peek().filter((x) => x.id !== id);
}

const isWanted = (a: Advice, { baseTick, money }: Snapshot): boolean => {
  const since = baseTick - (undone.get(a.id) ?? -AWAY_TICKS);
  return (since < 0 || since >= AWAY_TICKS) && (a.fix?.price ?? 0) <= money;
};

effect(() => {
  const s = snapshot.value,
    { machines } = machinesView.value;
  if (s === null || s.sandbox) {
    now = steady.NOTHING;
    undone.clear();
    all.value = [];
    return;
  }
  const at = performance.now(),
    deeds = deedsOf(s, machines);
  if (deeds === now.deeds && s.baseTick >= last.tick && at - last.at < EVERY_MS) {
    return;
  }
  last = { at, tick: s.baseTick };
  now = steady.settle(now, adviceFor({ s, machines, view: inView.peek(), alerts: machineAlerts(s) }), deeds);
  all.value = now.list.filter((x) => isWanted(x, s));
});

/** A lesson or a guide says what to do next by itself: while one is up no screen gives other advice. */
const isTaught = computed(() => {
  const s = snapshot.value,
    st = tutorial.value;
  return s === null || shownStep(s, st) !== null || shownOffer(s, st) || shownGuide(s, st) !== null;
});

const NONE: readonly Advice[] = [];

/** The advice, the worst problem first. Empty: nothing to do, or a lesson speaks. */
export const adviceNow = computed(() => (isTaught.value ? NONE : all.value));

/** The first advice about this machine or the whole business; null: about any. */
export const adviceAt = (machine: number | null): Advice | null =>
  adviceNow.value.find(
    (a) => a.weight !== 'more' && (machine === null || a.machine === null || a.machine === machine),
  ) ?? null;

effect(() => {
  nextSpeaks.value = adviceNow.value.length > 0;
});
