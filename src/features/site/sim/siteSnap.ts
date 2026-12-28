// What the page sees of the room's power and air (`snapTypes.ts`).

import type { Business } from '@/worker/game/business';
import { RACK_IDS } from '@/worker/game/site/racks';
import { strain, ticksToLatch, ticksToTrip } from './breaker';
import { CIRCUITS, continuousW, ratedW } from './circuits';
import * as goal from './full';
import { climateSnap } from './climateSnap';
import { sumW } from './power';
import { batterySnap, stripSnap, withOutlets } from './rackSnap';
import type * as snap from './snapTypes';

function circuitSnap(biz: Business, c: (typeof CIRCUITS)[number]): snap.SnapCircuit {
  const { power } = biz.site;
  const breaker = power.breakers[c.id];
  const watts = sumW(power.loads[c.id]);
  return {
    id: c.id,
    name: c.name,
    amps: c.amps,
    ratedW: ratedW(c),
    continuousW: continuousW(c),
    owned: power.has(c.id),
    closed: breaker.closed,
    warm: power.warm.has(c.id),
    strain: strain(breaker),
    watts,
    tripIn: ticksToTrip(breaker, watts / ratedW(c)),
    latchIn: ticksToLatch(breaker),
    loads: withOutlets(biz, power.loads[c.id]),
  };
}

/** How far the room is from the last goal. */
const fullSnap = ({ site: { power }, trade }: Business): NonNullable<snap.SnapPower['full']> => ({
  meanW: power.meanW,
  goalW: goal.FULL_W,
  minutes: goal.steadyMinutes(trade.s.rows),
  goalMinutes: goal.STEADY_MINUTES,
  at: power.fullAt,
});

export function roomSnap(biz: Business): { power: snap.SnapPower; climate: snap.SnapClimate } {
  const { power, racks } = biz.site;
  const here = RACK_IDS.filter((id) => racks.has(id));
  return {
    power: {
      cut: biz.room.powerCut,
      ...(here.length > 0 || power.meanW >= goal.IN_SIGHT_W || power.fullAt !== null ? { full: fullSnap(biz) } : {}),
      circuits: CIRCUITS.map((c) => circuitSnap(biz, c)),
      batteries: here.flatMap((rack) => batterySnap(biz, rack)),
      strips: Object.fromEntries(here.map((r) => [r, { a: stripSnap(biz, r, 0), b: stripSnap(biz, r, 1) }])),
    },
    climate: climateSnap(biz),
  };
}
