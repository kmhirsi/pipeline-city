// The machines as the wall sees them: their supplies, their cords, and what a dead circuit does to them. Every function takes a `Game`.

import { isServer, workingSupplies } from '../../board/sim';
import type { Supply } from '../../board/sim/boardPower';
import { cordOf } from '../../board/sim/cableList';
import type { Game } from '@/worker/game/game';
import { nameOfOutlet } from './circuits';
import type { Consumer } from './types';

/** The number at the end of a slot's id: the bay of a supply. Kept: every tick asks it for every supply. */
const bays = new Map<string, number>();
function bayOf(slot: string): number {
  const bay = bays.get(slot) ?? Number(/\d+$/u.exec(slot)?.[0] ?? 0);
  bays.set(slot, bay);
  return bay;
}

/** A burnt supply takes and gives nothing, and neither does one of a server with its cord out. */
function plugged(g: Game): readonly Supply[] {
  const good = workingSupplies(g.board);
  return isServer(g.board) ? good.filter((s) => g.cables[cordOf(s.dev.slot)] === true) : good;
}

export const consumerOf = (g: Game): Consumer => ({
  id: g.id,
  name: g.name,
  watts: g.wallW,
  place: g.biz.site.power.placeOf(g.id),
  supplies: plugged(g).map((s) => ({ bay: bayOf(s.dev.slot), watts: s.spec.watts })),
});

/** The supply bays of a server that have power: the cord is in, and its outlet is live. */
export function fedSlots(g: Game): ReadonlySet<string> {
  const { power } = g.biz.site,
    place = power.placeOf(g.id),
    fed = new Set<string>();
  for (const { dev } of plugged(g)) {
    if (power.gives(place, power.feedOf({ id: g.id, place }, bayOf(dev.slot)))) {
      fed.add(dev.slot);
    }
  }
  return fed;
}

/** The machine has power at one supply at least. */
export const hasPower = (g: Game): boolean => g.biz.site.power.liveBays(consumerOf(g)).length > 0;

/** The machine waits in Parts, by itself or with its rack. */
export const inParts = ({ id, kind, place, biz: { site } }: Game): boolean =>
  kind === 'pc' ? place === null : site.power.spotOf(site.power.placeOf(id)) === null;

/** Why the outlets of this machine are dead, or null. */
export function darkReason(g: Game): string | null {
  const { power } = g.biz.site;
  const m = consumerOf(g);
  if (inParts(g)) {
    return `${g.name} is in Parts: put it in the room first`;
  }
  if (!power.dark(m)) {
    return null;
  }
  const dead = new Set(m.supplies.map((s) => power.feedOf(m, s.bay)));
  if (dead.has('battery')) {
    dead.delete('battery');
    dead.add(power.batteryCircuit(m.place));
  }
  const names = [...dead].map((id) => nameOfOutlet(id).toLowerCase()).join(' and the ');
  return `the breaker of the ${names} is off: take load away, then switch it on in Room power`;
}

/** A hard power-off for every machine that has lost its power. A server remembers it, and starts by itself later. */
export function cutDark(machines: readonly Game[]): void {
  for (const g of machines) {
    const { power } = g.biz.site;
    if (g.powered && power.dark(consumerOf(g))) {
      if (g.kind === 'server') {
        power.waiting.add(g.id);
      }
      g.powerButton();
    }
  }
}

/** The power is back: the servers that lost it start by themselves, as a server is set to do. */
export function wakeWaiting(machines: readonly Game[]): void {
  for (const g of machines) {
    const { power } = g.biz.site;
    if (power.waiting.has(g.id) && hasPower(g)) {
      power.waiting.delete(g.id);
      if (!g.powered) {
        g.powerButton();
      }
    }
  }
}
