// What takes power in the room beside the machines: small and fixed (SITE.md "The small things"). All of it is on the room's circuit.

import type { Load } from './types';

/** What the room has now. */
interface RoomNow {
  /** Tier of the router, 0 with none. */
  router: number;
  /** There is an internet plan: its modem is on. */
  plan: boolean;
  /** The laptop is on the desk. */
  laptop: boolean;
  /** A PC is on: so is the monitor. */
  screen: boolean;
}

const LAMPS_W = 20;
/** Over the 3 W that a PC's own meter counts for it. */
const MONITOR_W = 27;
const LAPTOP_W = 20;
const MODEM_W = 9;
const routerW = (tier: number): number => 5 + 3 * tier;

const gear = (id: string, name: string, watts: number): Load => ({ id, name, kind: 'gear', watts });

export function gearLoads(now: RoomNow): Load[] {
  return [
    gear('lamps', 'Lamps', LAMPS_W),
    ...(now.screen ? [gear('monitor', 'Monitor', MONITOR_W)] : []),
    ...(now.laptop ? [gear('laptop', 'Laptop', LAPTOP_W)] : []),
    ...(now.router > 0 ? [gear('router', 'Router', routerW(now.router))] : []),
    ...(now.plan ? [gear('modem', 'Modem', MODEM_W)] : []),
  ];
}
