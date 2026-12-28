// What the machines will take from each circuit in play, not what they take this second: Start all counts with it (`fleetPower.ts`).

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import { AMBIENT_C, fullDrawW } from '../../board/sim';
import { CIRCUITS, ratedW } from './circuits';
import { consumerOf } from './machines';
import { noLoads, plugMachine, sumW } from './power';
import { plugRest } from './siteTick';
import type { CircuitId, Consumer } from './types';

/** What a machine takes in play, of what it takes flat out: a full room peaks near 0.44 (SITE.md), and a little stays free. */
const IN_PLAY = 0.5;
/** In hot air the fans turn faster and the chips leak: so much more for each °C over a normal room (SITE.md, measured from 25 to 52 °C). */
const HOTTER = 0.007;

export type Watts = Record<CircuitId, number>;

/** A machine as the wall will see it. */
export const inPlay = (g: Game): Consumer => {
  const over = Math.max(0, g.biz.site.climate.airC - AMBIENT_C);
  return { ...consumerOf(g), watts: Math.max(g.wallW, fullDrawW(g.board) * IN_PLAY * (1 + HOTTER * over)) };
};

/** What these machines take from each circuit. `rest`: with all that hangs there beside the machines. */
export function wattsOf(biz: Business, machines: readonly Consumer[], rest: boolean): Watts {
  const { power, racks } = biz.site,
    loads = noLoads(racks);
  for (const m of machines) {
    plugMachine(power, m, loads);
  }
  if (rest) {
    plugRest(biz, loads); // (counted here: a loaded game starts its machines before the first tick)
  }
  for (const { id } of racks.list) {
    const watts = sumW(loads[id] ?? []);
    if (watts > 0) {
      loads[power.batteryCircuit(id)].push({ id: `battery.${id}`, name: id, kind: 'battery', watts });
    }
  }
  return { room: sumW(loads.room), rack: sumW(loads.rack) };
}

/** The circuit that would carry more than its breaker is rated for with `more` on it too. */
export const overloaded = (
  { site: { power } }: Business,
  used: Watts,
  more: Watts,
): (typeof CIRCUITS)[number] | undefined =>
  CIRCUITS.find((c) => power.has(c.id) && more[c.id] > 0 && used[c.id] + more[c.id] > ratedW(c));
