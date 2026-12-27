// What the button of the Jobs window does: it opens the page of the shop or the panel where the player can change the thing.
import { effect } from '@preact/signals';
import { focusMachine, inView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { closeLog, logTab } from '@/core/ui/panels/logState';
import { openMachine, openShop, openShopAt } from '@/core/ui/state';
import { ladderFor, nextUpgrade } from '@/features/economy/ui/shop/picker';
import type { LadderStep, PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { Snapshot } from '@/worker/protocol';
import { openAlmanacFor } from '../almanacState';
import type { Cause, Next } from './cause';

/** The next part up that the player's level lets in (it can be too dear). */
const openPart = (ladder: LadderStep[]): LadderStep | undefined =>
  nextUpgrade(ladder.filter((r) => r.state !== 'level' && r.state !== 'locked'));

/** When the shop has a better part of this kind than the one in the machine in view. */
export const nextIn =
  (s: Snapshot) =>
  (kind: PickerKind): Next => {
    const ladder = ladderFor(s, kind);
    return openPart(ladder) ? 'now' : (nextUpgrade(ladder)?.lock?.level ?? 'never');
  };

/** The shop at the next part of this kind for the machine in view. */
function shopAt(kind: PickerKind): void {
  const s = snapshot.peek(),
    ladder = s ? ladderFor(s, kind) : [],
    part = openPart(ladder) ?? nextUpgrade(ladder) ?? ladder.at(-1);
  if (part) {
    openShopAt(part.specId);
  } else {
    openShop();
  }
}

/** Runs `then` once this machine is in view (null: now). The view changes with the snapshot that the sim sends back. */
function withMachine(id: number | null, then: () => void): void {
  if (id === null || inView.peek() === id) {
    then();
    return;
  }
  let stop: (() => void) | null = null;
  stop = effect(() => {
    if (inView.value === id) {
      queueMicrotask(() => {
        stop?.();
        then();
      });
    }
  });
  focusMachine(id);
}

/** The almanac at the page of a kind of job. */
export function openPage(kind: string): void {
  closeLog();
  openAlmanacFor(kind);
}

export function goTo({ goal, machine }: Pick<Cause, 'goal' | 'machine'>): void {
  if (goal.to === 'past') {
    logTab.value = 'past';
    return;
  }
  withMachine(machine, () => {
    if (goal.to === 'shop') {
      shopAt(goal.kind);
      return;
    }
    closeLog();
    if (goal.to === 'network') {
      openMachine('network');
    }
  });
}
