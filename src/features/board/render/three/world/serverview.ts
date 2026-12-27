// A server in view (docs/render/rack.md "In the game"). A server is never drawn as a PC: it stands in its rack. The last PC that was in view stays the one in
// focus (`Held.focus`), and lives on by its own snapshot, which the page asks the sim for now and then (`readMachine`, `pcask.ts`).
import { signal } from '@preact/signals';
import { inView, machinesView, opensAt } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import type { Machine3D } from '../machine3d';
import type { Held } from './held';
import type { Scope } from './types';

/** Goes up with each answer about that PC: the world is built again from it. */
export const asideRev = signal(0);

/** The server in view; null: a PC is in view, or there is no game. */
export const serverInView = (): MachineSummary | null =>
  machinesView.peek().machines.find((m) => m.id === inView.peek() && m.kind === 'server') ?? null;

/** What the room and the desk show of the machine in view, whichever that is. */
const roomOf = ({ tray, business, baseTick }: Snapshot): Partial<Snapshot> => ({
  tray,
  business: business ?? null,
  baseTick,
});

/** The PC in focus and its snapshot now (null: no game, or it has not come yet). */
export function shownPc(held: Pick<Held, 'focus' | 'snap' | 'aside'>): { id: number; s: Snapshot | null } {
  const live = snapshot.peek();
  if (!live || !serverInView()) {
    return { id: inView.peek(), s: live };
  }
  const pc = held.aside ?? held.snap;
  return { id: held.focus, s: pc && { ...pc, ...roomOf(live) } };
}

/** The machine in the case whose parts the ids of the snapshot name; null while a server is in view: its parts are not that one's. */
export const namedMachine = ({ machine }: Pick<Held, 'machine'>): Machine3D | null => (serverInView() ? null : machine);

/** The machine that the game opens at has come late, and the player has moved the view meanwhile: the view stays theirs. */
export function openedLate({ cam }: Scope, id: number | null): boolean {
  if (id === null || opensAt.peek() !== id || cam.atOverview) {
    return false;
  }
  opensAt.value = null;
  return true;
}
