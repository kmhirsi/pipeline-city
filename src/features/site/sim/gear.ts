// What takes power in the room beside the machines: small things (SITE.md "The small things"). Those of the desk are on the room's circuit, a switch hangs in its rack.

import type { Business } from '@/worker/game/business';
import { shelfName, shelfOf } from '@/worker/game/site/places';
import { rackName } from '@/worker/game/site/racks';
import type * as racks from '@/worker/game/site/racks';
import { UNLOCK } from '../../business/sim/config';
import { SMALL_SWITCH, switchWatts } from '../../network/sim/rackswitch';
import type { Load } from './types';

const LAMPS_W = 20;
/** Over the 3 W that a PC's own meter counts for it. */
const MONITOR_W = 27;
const LAPTOP_W = 20;
const MODEM_W = 9;
const routerW = (tier: number): number => 5 + 3 * tier;

const gear = (id: string, name: string, watts: number): Load => ({ id, name, kind: 'gear', watts });

/** The small switch of each shelf, with a link to each PC there that is on and one uplink. */
const smallSwitches = ({ machines, site }: Business): Load[] =>
  [...site.small.at].map((shelf) => {
    const up = machines.filter((g) => g.kind === 'pc' && g.powered && shelfOf(g.place) === shelf).length;
    return gear(
      `switch.${shelf}`,
      `Small switch, ${shelfName(shelf)}`,
      switchWatts({ copper: up + 1, cages: 0 }, 0, SMALL_SWITCH),
    );
  });

/** The lamps, the monitor while a PC is on, the laptop, the router and the modem of the internet plan, the small switches. */
export function deskLoads(biz: Business): Load[] {
  const { machines, room, level } = biz;
  return [
    gear('lamps', 'Lamps', LAMPS_W),
    ...(machines.some((g) => g.kind === 'pc' && g.powered) ? [gear('monitor', 'Monitor', MONITOR_W)] : []),
    ...(level >= UNLOCK.accounts ? [gear('laptop', 'Laptop', LAPTOP_W)] : []),
    ...(room.routerTier > 0 ? [gear('router', 'Router', routerW(room.routerTier))] : []),
    ...(room.ispTier > 0 ? [gear('modem', 'Modem', MODEM_W)] : []),
    ...smallSwitches(biz),
  ];
}

/** The switch of a rack, with a link to each server that is on and one to the router. */
export function switchLoad({ machines, site }: Business, rack: racks.RackId): Load | null {
  if (!site.racks.gearOf(rack).some((g) => g.kind === 'switch')) {
    return null;
  }
  const up = machines.filter((g) => g.powered && site.power.placeOf(g.id) === rack).length;
  const load = gear(`switch.${rack}`, `Switch, ${rackName(rack)}`, switchWatts({ copper: up, cages: 1 }, 0));
  return { ...load, rack };
}
