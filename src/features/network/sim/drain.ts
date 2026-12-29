// Game feature: a machine takes no new client (docs/SERVER_RACK.md "A machine that takes no clients"), so the player can change it with no lost job. It ends what it has begun.
// The jobs that only wait go back to the router when another machine can do them. The others take its share. A start of the machine ends it. `setDrain` is a `Game`
// method (see game.ts), re-exported from network.ts.

import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import type { Result } from '@/worker/game/types';

/** A machine that takes no clients: the jobs that it still has (on the way in, waiting, running, and results on the way out); 0: it is empty. */
export interface DrainSnap {
  left: number;
}

/** Whether new clients come to this machine. */
export const takesClients = (g: Game): boolean => !g.draining;

/** Another machine that would take this job now, or later when it has a free place. */
const otherFor = (g: Game, k: Key): Game | undefined =>
  g.biz.serversFor(k.cls).find((m) => m !== g && m.linkUsable && takesClients(m) && g.runnable(k, m.capsWith(true)));

/** The jobs that wait on this machine go back to the router, for the machines that can do them. The ones that run, or that nobody else can do, stay. Gives their number. */
export function handBack(g: Game): number {
  let jobs = 0;
  for (const k of g.spool.filter((x) => otherFor(g, x) !== undefined)) {
    if (g.giveUpJob(k.id).ok) {
      g.offersQ.giveBack(k);
      jobs++;
    }
  }
  return jobs;
}

/** The machine takes no new clients (`on`), or takes them again. */
export function setDrain(this: Game, on: boolean): Result {
  if (!this.os) {
    return { ok: false, reason: 'needs an OS: the clients come over the network, and the OS brings them in' };
  }
  if (on === this.draining) {
    return { ok: false, reason: on ? 'it takes no new clients already' : 'it takes clients already' };
  }
  this.draining = on;
  const jobs = on ? handBack(this) : 0;
  if (on) {
    const moved = jobs === 0 ? '' : `, ${jobs} of its waiting jobs go to other machines`;
    this.note('net', `${this.name} takes no new clients${moved}`);
  } else {
    this.note('net', `${this.name} takes clients again`);
  }
  return { ok: true };
}
