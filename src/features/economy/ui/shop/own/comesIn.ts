// A PC, a rack or a server was bought: the shop goes, and the view goes to it. It costs more than all before it, so the player sees it stand.
import { effect } from '@preact/signals';
import { focusMachine, machinesView } from '@/app/machinesView';
import { closeShop } from '@/core/ui/state';
import { flyTo } from '@/features/board/render/board';
import { RACK_OFFERS } from '../../../sim/machineOffers';
import type { LadderStep } from '../picker';

/** The game answers a purchase with its next snapshots (ms). */
const ANSWER_MS = 3000;

/** Shows the server that is not among `before`, as soon as it stands. */
function showNewServer(before: ReadonlySet<number>): void {
  let done = false;
  const stop = effect(() => {
    const made = machinesView.value.machines.find((m) => m.kind === 'server' && !before.has(m.id));
    if (made && !done) {
      done = true;
      queueMicrotask(() => {
        stop();
        focusMachine(made.id);
      });
    }
  });
  setTimeout(stop, ANSWER_MS);
}

/** Call it before the purchase of the step goes out. */
export function seeItCome({ specId, goesTo }: LadderStep): void {
  if (goesTo === 'desk') {
    // (the view goes to a second PC by itself)
    closeShop();
    return;
  }
  const offer = RACK_OFFERS.find((o) => o.id === specId);
  if (offer === undefined) {
    return;
  }
  closeShop();
  if (offer.brings.chassis === undefined) {
    flyTo(`rack.${offer.rack}`);
  } else {
    showNewServer(new Set(machinesView.peek().machines.map((m) => m.id)));
  }
}
