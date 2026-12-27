// The first snapshot of a game waits until the 3D world stands for it: the menu's room stays, with its lamps down, and the page has its turns, while the
// room and the machine are built a slice at a time (`features/board/render/three/world/gameload.ts`). With no 3D world nothing waits.
import { signal } from '@preact/signals';
import type { FromSim, Snapshot } from '../worker/protocol';
import { booted } from './boot';
import { stillAsked } from './menu/stillTool';
import { NO_MACHINES } from './machinesView';

type First = Extract<FromSim, { type: 'snapshot' }>;

/** Set by the 3D world: builds what the snapshot `s` of the PC `inView` needs (null: the room of a new game), beside what stands. It resolves in any case. */
export const worldHooks: {
  prepare: ((s: Snapshot | null, inView: number) => Promise<void>) | null;
  /** What was built beside goes: nobody takes it. */
  drop: (() => void) | null;
} = { prepare: null, drop: null };

/** The saved game's case stands in the menu's room, empty and dark: the PC in it is still built, and takes its place with the lamps on. */
export const standIn = signal(false);

/** The newest snapshot of a game whose world is still built. */
let waiting: { last: First } | null = null;

/** Set while the page loads: hears the first snapshot of the saved game at once. It shows once the boot screen has gone and the world is built for it. */
let title: ((s: Snapshot) => void) | null = null;

/** The next game to start is the one behind the menu as the page loads: `heard` is given its first snapshot, before it shows. */
export function titleFirst(heard: (s: Snapshot) => void): void {
  title = heard;
}

/** A game waits for its world. */
export const firstWaits = (): boolean => waiting !== null;

/** The game that waited is off. */
export function dropFirst(): void {
  waiting = null;
  title = null;
  standIn.value = false;
}

const untilBooted = async (): Promise<void> =>
  new Promise((resolve) => {
    const off = booted.subscribe((b) => {
      if (b) {
        queueMicrotask(() => {
          off();
          resolve();
        });
      }
    });
  });

async function showBuilt(w: { last: First }, show: (m: First) => void): Promise<void> {
  if (!booted.peek()) {
    await untilBooted();
  }
  if (waiting === w && !stillAsked()) {
    await worldHooks.prepare?.(w.last.snapshot, w.last.machine);
  }
  // (the stills show the room as it first stands: with the empty case)
  if (waiting === w && !stillAsked()) {
    waiting = null;
    show(w.last);
    standIn.value = false;
  }
}

/** Shows the snapshot message `m`; one that comes before the game shows (`first`) waits for the world, and the newest of them shows then. */
export function showWhenBuilt(m: First, first: boolean, show: (m: First) => void): void {
  if (!first || !(worldHooks.prepare ?? title)) {
    show(m);
  } else if (waiting) {
    waiting.last = m;
  } else {
    waiting = { last: m };
    title?.(m.snapshot);
    void showBuilt(waiting, show);
  }
}

/** The player chooses a new game (`on`): its room is built beside what stands, for the game to take. Off: the player goes back, and it goes. */
export function newRoomAside(on: boolean): void {
  if (waiting) {
    return; // (the saved game's PC is on its way: it comes first)
  }
  if (on) {
    void worldHooks.prepare?.(null, NO_MACHINES.inView);
  } else {
    worldHooks.drop?.();
  }
}
