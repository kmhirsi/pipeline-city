// What the button of the Jobs window does: it opens the page of the shop or the panel where the player can change the thing.
import { snapshot } from '@/app/store';
import { closeLog, logTab } from '@/core/ui/panels/logState';
import { openMachine, openShop, openShopAt } from '@/core/ui/state';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import { flyTo } from '@/features/board/render/board';
import type { Snapshot } from '@/worker/protocol';
import { openAlmanacFor } from '../almanacState';
import { canHave, showPart } from '@/features/economy/ui/progress/next/showPart';
import type { Cause } from './cause';
import { withMachine } from './withMachine';

/** Whether the player can have a better part of this kind now, for the machine in view: open at his level, paid, and it works here (as the next step says). */
export const nextIn =
  (s: Snapshot) =>
  (kind: PickerKind): 'now' | 'never' =>
    canHave(s, kind) ? 'now' : 'never';

/** The shop at the next part of this kind for the machine in view. */
function shopAt(kind: PickerKind): void {
  const s = snapshot.peek(),
    show = s && showPart(s, kind);
  if (show) {
    openShopAt(show.specId);
  } else {
    openShop();
  }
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
    } else if (goal.to === 'room' && machine === null) {
      flyTo(goal.at); // (another machine: the view goes there with the focus)
    }
  });
}
