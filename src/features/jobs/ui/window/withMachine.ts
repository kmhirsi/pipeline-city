// Brings a machine into view before something that is about the machine in view.
import { effect } from '@preact/signals';
import { focusMachine, inView } from '@/app/machinesView';

/** Runs `then` once this machine is in view (null: now). The view changes with the snapshot that the sim sends back. */
export function withMachine(id: number | null, then: () => void): void {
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
