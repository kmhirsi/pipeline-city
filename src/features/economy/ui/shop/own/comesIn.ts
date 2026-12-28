// What a press of Buy does. A server: the shop goes, and the view goes to it in its rack. It costs more than all before it, so the player sees it stand. A PC and a rack come
// into the hand in place of this (`waiting.ts`).
import { effect } from '@preact/signals';
import { focusMachine, machinesView } from '@/app/machinesView';
import { purchase } from '@/app/store';
import { closeShop } from '@/core/ui/state';
import type { LadderStep } from '../picker';
import { buyWhole } from './waiting';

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

export function buyStep({ specId, goesTo }: LadderStep): void {
  if (goesTo === 'room') {
    buyWhole(specId);
    return;
  }
  if (goesTo === 'rack') {
    closeShop();
    showNewServer(new Set(machinesView.peek().machines.map((m) => m.id)));
  }
  purchase(specId);
}
