// The battery supply of a rack, one tick at a time (SITE.md "The battery supply"). Its numbers are in `rackbattery.ts`. Pure.

import { batteryMinutes, chargeHours, RACK_BATTERY, wallWatts } from '../../board/sim/rackbattery';
import { AMBIENT_C } from '../../board/sim/specs';
import type { Battery } from './types';

/** Full discharges until sealed lead cells are worn out. */
const CYCLES = 250;
/** The life of the cells in ticks at the room's normal temperature: it halves for each 10 degrees more. */
const LIFE_TICKS = RACK_BATTERY.years * 365 * 86_400;
const HALF_LIFE_C = 10;
/** What wears off until the cells are to be replaced. */
const WEAR = 1 - RACK_BATTERY.worn;
/** What goes into the cells while they charge: the rest of the charger's watts is heat. */
const STORE_W = RACK_BATTERY.chargerWatts / 1.2;
/** From here to full it does not start its charger: a cell that rests loses a little. */
const TOP_UP = 0.98;

export const newBattery = (): Battery => ({ charge: 1, health: 1, shut: false, wallW: 0, storeW: 0 });

/** Its outlets have power: from the wall, or from its cells. */
export const gives = (b: Battery, wall: boolean): boolean => wall || (b.charge > 0 && !b.shut);

/** How long its cells carry this load (ticks), or null when nothing hangs on it. */
export function ticksLeft(b: Battery, watts: number): number | null {
  const minutes = batteryMinutes(watts, b);
  return Number.isFinite(minutes) ? Math.ceil(minutes * 60) : null;
}

function drain(b: Battery, watts: number): void {
  b.wallW = 0;
  b.storeW = 0;
  if (b.shut || b.charge <= 0 || watts <= 0) {
    return;
  }
  if (watts > RACK_BATTERY.watts) {
    b.shut = true;
    return;
  }
  const used = Math.min(b.charge, 1 / (60 * batteryMinutes(watts, { charge: 1, health: b.health })));
  b.storeW = -watts / RACK_BATTERY.efficiency.battery;
  b.charge -= used;
  b.health -= (WEAR * used) / CYCLES;
  b.shut = b.charge <= 0;
}

function fill(b: Battery, watts: number): void {
  const charging = b.storeW > 0 ? b.charge < 1 : b.charge < TOP_UP;
  b.shut = false;
  b.wallW = wallWatts(watts, charging);
  b.storeW = charging ? STORE_W : 0;
  b.charge = charging ? Math.min(1, b.charge + 1 / (chargeHours() * 3600 * b.health)) : b.charge;
}

/** One tick with `watts` on its outlets. `wall`: its own cord has power. */
export function stepBattery(b: Battery, { watts, wall, airC }: { watts: number; wall: boolean; airC: number }): void {
  b.health = Math.max(0.1, b.health - (WEAR / LIFE_TICKS) * 2 ** ((airC - AMBIENT_C) / HALF_LIFE_C));
  if (wall) {
    fill(b, watts);
  } else {
    drain(b, watts);
  }
}
