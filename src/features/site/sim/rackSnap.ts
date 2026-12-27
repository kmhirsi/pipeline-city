// What the page sees of the power of a rack (`snapTypes.ts`): its battery supply, its two strips, and where each cord can go.

import type { Business } from '@/worker/game/business';
import type { RackId } from '@/worker/game/site/racks';
import { RACK_BATTERY } from '../../board/sim/rackbattery';
import { ticksLeft } from './battery';
import { ampsOf, CIRCUITS } from './circuits';
import { sumW } from './power';
import type * as snap from './snapTypes';
import type { CircuitId, Load, Outlet, Place } from './types';

const OUTLETS: readonly Outlet[] = [...CIRCUITS.map((c) => c.id), 'battery'];

const circuitsAt = (biz: Business, place: Place): CircuitId[] =>
  CIRCUITS.map((c) => c.id).filter((id) => biz.site.power.offers(place, id));

function outletsOf(biz: Business, load: Load): Outlet[] {
  const { power } = biz.site;
  if (load.kind === 'machine' && load.machine !== undefined) {
    const place = power.placeOf(load.machine);
    return OUTLETS.filter((id) => power.offers(place, id));
  }
  if (load.kind === 'battery' && load.rack !== undefined) {
    return circuitsAt(biz, load.rack);
  }
  return load.kind === 'air' ? CIRCUITS.map((c) => c.id).filter((id) => power.has(id)) : [];
}

export const withOutlets = (biz: Business, loads: readonly Load[]): snap.SnapLoad[] =>
  loads.map((l) => ({ ...l, outlets: outletsOf(biz, l) }));

export function batterySnap(biz: Business, rack: RackId): snap.SnapBattery[] {
  const { power } = biz.site;
  const battery = power.battery(rack);
  if (!battery) {
    return [];
  }
  const circuit = power.batteryCircuit(rack);
  const loads = power.loads[rack] ?? [];
  const watts = sumW(loads);
  const { charge, health, storeW } = battery;
  const dark = power.gives(rack, 'battery') ? 'battery' : 'off';
  const line = storeW > 0 ? 'charging' : 'line';
  return [
    {
      rack,
      circuit,
      circuits: circuitsAt(biz, rack),
      mode: power.live(circuit) ? line : dark,
      charge,
      health,
      worn: health < RACK_BATTERY.worn,
      watts,
      maxW: RACK_BATTERY.watts,
      leftIn: ticksLeft(battery, watts),
      loads: withOutlets(biz, loads),
    },
  ];
}

export function stripSnap(biz: Business, rack: RackId, supply: number): snap.SnapStrip {
  const { power } = biz.site;
  const cords = Object.values(power.loads)
    .flat()
    .filter((l) => l.machine !== undefined && l.supply === supply && power.placeOf(l.machine) === rack);
  const fed = cords.some((l) => power.gives(rack, power.feedOf({ id: l.machine ?? 0, place: rack }, supply)));
  return { amps: ampsOf(sumW(cords)), dark: cords.length > 0 && !fed };
}
