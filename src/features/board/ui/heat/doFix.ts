// What the button of an advice does in the game: the shop at the part, the room's panel, or the thing in the machine with its card.
import { effect } from '@preact/signals';
import { selected } from '@/app/hover';
import { focusMachine, inView } from '@/app/machinesView';
import { openShopAt, roomPowerOpen } from '@/core/ui/state';
import type { HeatFix } from '../../sim/heat/types';
import { flyTo } from '../../render/board';

/** Runs `go` with the machine in view: at once, or when the view has come to it. */
function onMachine(machine: number, go: () => void): void {
  if (inView.peek() === machine) {
    go();
    return;
  }
  focusMachine(machine);
  const stop = effect(() => {
    if (inView.value === machine) {
      // (not in the effect itself: it is not made yet, and the snapshot of that machine comes in the same batch)
      setTimeout(() => {
        stop();
        go();
      }, 0);
    }
  });
}

/** `machine`: the one the advice is for. */
export function doFix(fix: HeatFix, machine: number): void {
  if (fix.do === 'room') {
    roomPowerOpen.value = true;
    return;
  }
  onMachine(machine, () => {
    if (fix.do === 'shop') {
      openShopAt(fix.id);
      return;
    }
    // (a loose plug has its card at the cable)
    flyTo(fix.id);
    selected.value = fix.id.replace(/^seat\./u, 'cable.');
  });
}
