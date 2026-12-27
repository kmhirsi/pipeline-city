// The first snapshot of a game waits until the 3D world stands for it: the "Starting…" card (or "Saving…") stays, and the page has its turns, while the
// room and the machine are built a slice at a time (`features/board/render/three/world/gameload.ts`). With no 3D world nothing waits.
import type { FromSim, Snapshot } from '../worker/protocol';
import { NO_MACHINES } from './machinesView';

type First = Extract<FromSim, { type: 'snapshot' }>;

/** Set by the 3D world: builds what the snapshot `s` of the PC `inView` needs (null: the title), beside what stands. It resolves in any case. */
export const worldHooks: {
  prepare: ((s: Snapshot | null, inView: number) => Promise<void>) | null;
} = { prepare: null };

/** The newest snapshot of a game whose world is still built. */
let waiting: { last: First } | null = null;

/** The game that waited is off. */
export function dropFirst(): void {
  waiting = null;
}

async function showBuilt(w: { last: First }, show: (m: First) => void): Promise<void> {
  await worldHooks.prepare?.(w.last.snapshot, w.last.machine);
  if (waiting === w) {
    waiting = null;
    show(w.last);
  }
}

/** Shows the snapshot message `m`; one that comes before the game shows (`first`) waits for the world, and the newest of them shows then. */
export function showWhenBuilt(m: First, first: boolean, show: (m: First) => void): void {
  if (!first || !worldHooks.prepare) {
    show(m);
  } else if (waiting) {
    waiting.last = m;
  } else {
    waiting = { last: m };
    void showBuilt(waiting, show);
  }
}

/** The player leaves the game: `then` runs once the title's world stands ready. */
export function titleBuilt(then: () => void): void {
  if (worldHooks.prepare) {
    // oxlint-disable-next-line promise/prefer-await-to-then -- fire and forget: nothing waits for the way out
    void worldHooks.prepare(null, NO_MACHINES.inView).then(then);
  } else {
    then();
  }
}
