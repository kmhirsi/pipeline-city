// The "Set up" sheet's open state, and what opens it: a drive or an OS that has just come to Parts, a press on Fit, the adviser, or "Change" (../../OS.md).
// `openSetup` is for every screen: it shows the machine first when another one is in view.
import { batch, computed, effect, signal } from '@preact/signals';
import { leaving } from '@/app/gameSignals';
import { focusMachine, inView } from '@/app/machinesView';
import { purchase, snapshot } from '@/app/store';
import { machineTab, openMachine, tutorial } from '@/core/ui/state';
import { shutWindows, windowOpen } from '@/features/economy/ui/shop/windowSlot';
import { shownStep } from '@/features/tutorial/ui/shownStep';
import type { Snapshot } from '@/worker/protocol';
import { isQuestion, needsSetup, setupOf } from './setupModel';
import type { Setup, SetupThing } from './setupTypes';

interface Open {
  machine: number;
  thing: SetupThing;
}

const open = signal<Open | null>(null);

/** What the sheet shows; null: it is shut, or the thing is not there any more. */
export const setupShown = computed<{ s: Snapshot; thing: SetupThing; setup: Setup } | null>(() => {
  const o = open.value,
    s = snapshot.value;
  if (o === null || s === null || o.machine !== inView.value) {
    return null;
  }
  const setup = setupOf(s, o.thing);
  return setup && { s, thing: o.thing, setup };
});

export function closeSetup(): void {
  open.value = null;
}

/** Opens the sheet on a thing for a machine (the one in view, unless `machine` says another). */
export function openSetup(thing: SetupThing, machine: number = inView.peek()): void {
  if (machine !== inView.peek()) {
    focusMachine(machine);
  }
  batch(() => {
    shutWindows();
    openMachine(null);
    open.value = { machine, thing };
  });
}

/** Opens the sheet on a drive or an OS; one that the player has not got is bought first, and the sheet opens as it comes to Parts. */
export function buyToSetUp(specId: string, thing: SetupThing | null, machine: number): void {
  if (thing) {
    openSetup(thing, machine);
  } else {
    if (machine !== inView.peek()) {
      focusMachine(machine); // (the sheet is of the machine in view)
    }
    purchase(specId);
  }
}

/** The sheet has the right edge: a window or the Machine drawer that opens takes the place. It shuts with the game too. */
effect(() => {
  if (machineTab.value !== null || windowOpen() || leaving.value) {
    open.value = null;
  }
});

/** Is there something to choose about this thing of Parts on the machine in view? The first build asks nothing. */
export function asks(s: Snapshot, thing: SetupThing): boolean {
  const setup = s.progress.poweredOn ? setupOf(s, thing) : null;
  return setup !== null && isQuestion(setup);
}

/** The number of the last purchase that the sheet knows; null: no game yet. */
let known: number | null = null;
let lastTick = 0;

/** The drive or the OS that the player has just bought, and that lies in Parts now. */
function justBought(s: Snapshot): string | null {
  const { deal } = s,
    before = known;
  known = deal?.seq ?? before ?? 0;
  if (before === null || deal === undefined || deal.seq === before || deal.kind !== 'buy' || deal.whole === true) {
    return null;
  }
  const last = s.inventory.at(-1);
  return last && needsSetup(last.kind) && !s.pendingSwaps.some((p) => p.invId === last.id) ? last.id : null;
}

effect(() => {
  const s = snapshot.value;
  if (s === null || s.baseTick < lastTick) {
    // (another game: what was open is of the one before it)
    known = null;
    open.value = null;
  }
  lastTick = s?.baseTick ?? 0;
  if (s === null) {
    return;
  }
  const invId = justBought(s);
  // (a lesson says what to do next by itself)
  if (invId !== null && shownStep(s, tutorial.peek()) === null && asks(s, { invId })) {
    openSetup({ invId });
  }
});
