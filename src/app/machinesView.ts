// The machines of the business as the page sees them: the one in view (its full snapshot is `snapshot`, `store.ts`) and the short account of every one.
// The store writes it with each snapshot, in one batch, so the two always speak of the same machine.
import { computed, signal } from '@preact/signals';
import type { MachineSummary, ToSim } from '../worker/protocol';
import { selected } from './hover';
import * as simLink from './simLink';

interface MachinesView {
  /** The id of the machine in view: commands go to it. */
  inView: number;
  /** Every machine in the order they were bought, the one in view too. Empty before a game. */
  machines: readonly MachineSummary[];
}

/** The id of the PC every game starts with. A message without a machine is for it. */
const FIRST = 1;

export const NO_MACHINES: MachinesView = { inView: FIRST, machines: [] };

export const machinesView = signal<MachinesView>(NO_MACHINES);

/** The id alone: it changes only when the view goes to another machine. */
export const inView = computed(() => machinesView.value.inView);

// (a part picked on one machine is not a part of the next one)
inView.subscribe(() => {
  selected.value = null;
});

/** The player has more than one machine: only then the screen names them. */
export const several = computed(() => machinesView.value.machines.length > 1);

/** The name of the machine in view. */
export const nameInView = computed(
  () => machinesView.value.machines.find((m) => m.id === inView.value)?.name ?? 'PC 1',
);

/** Shows another machine. The view changes with the snapshot that the sim sends back, so a command never goes to a machine that is not on the screen. */
export const focusMachine = (machine: number): simLink.Sent => simLink.send({ type: 'focus', machine });

/** Shows the next machine in the order they were bought, and after the last one the first. With one machine it does nothing. */
export function nextMachine(): void {
  const { inView: id, machines } = machinesView.peek();
  const next = machines[(machines.findIndex((m) => m.id === id) + 1) % machines.length];
  if (next !== undefined && next.id !== id) {
    focusMachine(next.id);
  }
}

/** The message for the machine in view, unless it names one itself. */
export function forView(m: ToSim): ToSim {
  const id = inView.peek();
  return id === FIRST ? m : { machine: id, ...m };
}
