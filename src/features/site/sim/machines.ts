// The machines as the wall sees them: their supplies, their cords, and what a dead circuit does to them. Every function takes a `Game`.

import { findDevices } from '../../board/sim';
import type { Game } from '@/worker/game/game';
import { CIRCUITS, nameOfCircuit } from './circuits';
import type { Consumer } from './types';

/** The number at the end of a slot's id: the bay of a supply. */
const bayOf = (slot: string): number => Number(/\d+$/u.exec(slot)?.[0] ?? 0);

/** A burnt supply still has its cord in, but it takes and gives nothing. */
export const consumerOf = (g: Game): Consumer => ({
  id: g.id,
  name: g.name,
  watts: g.wallW,
  place: g.biz.site.placeOf(g.id),
  supplies: findDevices(g.board, 'psu')
    .filter((d) => d.burnt !== true)
    .map((d) => bayOf(d.slot))
    .toSorted((a, b) => a - b),
});

/** The slots of the supplies whose cord has power: `workingSupplies(board, fed)` of a server takes them. */
export function fedSlots(g: Game): ReadonlySet<string> {
  const { room, site } = g.biz;
  const live = room.powerCut ? [] : site.power.liveSupplies(consumerOf(g));
  return new Set(
    findDevices(g.board, 'psu')
      .map((d) => d.slot)
      .filter((slot) => live.includes(bayOf(slot))),
  );
}

/** Why the outlet of this machine is dead, or null: the breaker of every circuit it is plugged into is off. */
export function darkReason(g: Game): string | null {
  const { power } = g.biz.site;
  const m = consumerOf(g);
  if (!power.dark(m)) {
    return null;
  }
  const dead = CIRCUITS.filter((c) => m.supplies.some((s) => power.feedOf(m, s) === c.id)).map((c) => c.id);
  const names = dead.map((id) => nameOfCircuit(id).toLowerCase()).join(' and the ');
  return `the breaker of the ${names} is off: take load away, then switch it on in Room power`;
}

/** A hard power-off for every machine that has lost its power. A server remembers it, and starts by itself later. */
export function cutDark(machines: readonly Game[]): void {
  for (const g of machines) {
    const { waiting } = g.biz.site.power;
    if (g.powered && g.biz.site.power.dark(consumerOf(g))) {
      if (g.kind === 'server') {
        waiting.add(g.id);
      }
      g.powerButton();
    }
  }
}

/** The power is back: the servers that lost it start by themselves, as a server is set to do. */
export function wakeWaiting(machines: readonly Game[]): void {
  for (const g of machines) {
    const { power } = g.biz.site;
    if (power.waiting.has(g.id) && !power.dark(consumerOf(g))) {
      power.waiting.delete(g.id);
      if (!g.powered) {
        g.powerButton();
      }
    }
  }
}
