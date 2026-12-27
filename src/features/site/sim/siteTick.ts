// One tick of the room, after its machines: the breakers take what the machines drew, and all of it warms the air. It draws no random number.

import type { Business } from '@/worker/game/business';
import { UNLOCK } from '../../business/sim/config';
import { CIRCUITS, continuousW, nameOfCircuit, ratedW } from './circuits';
import { stepClimate } from './climate';
import { gearLoads } from './gear';
import { consumerOf, cutDark } from './machines';
import { noLoads, plugMachine, stepWall, sumW } from './power';
import type { Loads } from './types';

/** What is plugged in, and what each thing takes now. */
function plugged(biz: Business): Loads {
  const { machines, room, site } = biz;
  const out = noLoads();
  for (const g of machines) {
    plugMachine(site.power, consumerOf(g), out);
  }
  if (site.power.live('room')) {
    out.room.push(
      ...gearLoads({
        router: room.routerTier,
        plan: room.ispTier > 0,
        laptop: biz.level >= UNLOCK.accounts,
        screen: machines.some((g) => g.kind === 'pc' && g.powered),
      }),
    );
  }
  const { airCon } = site.climate;
  if (airCon) {
    const watts = site.power.live(airCon.circuit) ? airCon.drawW : 0;
    out[airCon.circuit].push({ id: 'air', name: 'Air conditioner', kind: 'air', watts });
  }
  return out;
}

const watt = (w: number): string => `${Math.round(w)} W`;

function wallTick(biz: Business, loads: Loads): void {
  for (const e of stepWall(biz.site.power, loads)) {
    const spec = CIRCUITS.find((c) => c.id === e.circuit);
    const name = nameOfCircuit(e.circuit).toLowerCase();
    if (spec && e.kind === 'trip') {
      biz.first.note('fault', `the breaker of the ${name} tripped: ${watt(e.watts)} on ${watt(ratedW(spec))}`);
    } else if (spec) {
      biz.first.note(
        'power',
        `the wire of the ${name} is warm: ${watt(e.watts)}, and it is made for ${watt(continuousW(spec))} all day`,
      );
    }
  }
}

export function tickSite(biz: Business): void {
  const { machines, room, site } = biz;
  const loads = room.powerCut ? noLoads() : plugged(biz);
  // The compressor stands outside: what the air conditioner takes does not stay in the room.
  const heatW = CIRCUITS.reduce((sum, c) => sum + sumW(loads[c.id].filter((l) => l.kind !== 'air')), 0);
  wallTick(biz, loads);
  if (!room.powerCut) {
    cutDark(machines);
  }
  const { airCon } = site.climate;
  stepClimate(site.climate, heatW, airCon !== null && airCon.on && !room.powerCut && site.power.live(airCon.circuit));
}
