// What the page sees of the room's air (`snapTypes.ts`).

import type { Business } from '@/worker/game/business';
import { AMBIENT_C } from '../../board/sim/specs';
import { airUnit, gainAt } from './airUnits';
import { HELD_W, OUTSIDE_C, perMinuteC, settlesC } from './climate';
import type * as snap from './snapTypes';
import type { AirCon } from './types';

function airConSnap(airCon: AirCon, roomC: number, live: boolean): snap.SnapAirCon {
  const unit = airUnit(airCon.model);
  const gain = airCon.coolingW > 0 ? gainAt(unit, { movedW: airCon.coolingW, roomC }) : 0;
  return { ...airCon, name: unit.name, maxW: unit.maxW, gain, live };
}

export function climateSnap(biz: Business): snap.SnapClimate {
  const { climate, power } = biz.site;
  const { airC, heatW, warmingW, airCon } = climate;
  const live = airCon !== null && power.live(airCon.circuit);
  return {
    airC,
    outsideC: OUTSIDE_C,
    heatW,
    heldW: HELD_W,
    normalC: AMBIENT_C,
    warmingW,
    perMinuteC: perMinuteC(climate),
    settlesC: settlesC(climate, live && airCon.on),
    airCon: airCon && airConSnap(airCon, airC, live),
  };
}
