// What the page sees of the room's power and air (`snapTypes.ts`).

import type { Business } from '@/worker/game/business';
import { RACK_IDS } from '@/worker/game/site/racks';
import { AMBIENT_C } from '../../board/sim/specs';
import { strain, ticksToLatch, ticksToTrip } from './breaker';
import { CIRCUITS, continuousW, ratedW } from './circuits';
import { AIR_MAX_W, HELD_W, OUTSIDE_C } from './climate';
import { FULL_W } from './full';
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

export function roomSnap(biz: Business): { power: snap.SnapPower; climate: snap.SnapClimate } {
  const { climate, power, racks } = biz.site;
  const here = RACK_IDS.filter((id) => racks.has(id));
  return {
    power: {
      cut: biz.room.powerCut,
      ...(here.length > 0 ? { full: { meanW: power.meanW, goalW: FULL_W, at: power.fullAt } } : {}),
      circuits: CIRCUITS.map((c) => circuitSnap(biz, c)),
      batteries: here.flatMap((rack) => batterySnap(biz, rack)),
      strips: Object.fromEntries(here.map((r) => [r, { a: stripSnap(biz, r, 0), b: stripSnap(biz, r, 1) }])),
    },
    climate: {
      airC: climate.airC,
      outsideC: OUTSIDE_C,
      heatW: climate.heatW,
      heldW: HELD_W,
      normalC: AMBIENT_C,
      airCon: climate.airCon && { ...climate.airCon, maxW: AIR_MAX_W },
    },
  };
}
