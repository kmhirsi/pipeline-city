// What the player does at the breaker panel, at the cords and with the remote control (SITE.md "The panel").

import type { Business } from '@/worker/game/business';
import { placeSpec } from '@/worker/game/site/places';
import { isRackId, rackName } from '@/worker/game/site/racks';
import type * as racksTypes from '@/worker/game/site/racks';
import type { Result } from '@/worker/game/types';
import { ticksToLatch } from './breaker';
import { CIRCUITS, nameOfOutlet } from './circuits';
import { TARGET_MAX_C, TARGET_MIN_C } from './climate';
import { consumerOf, cutDark, wakeWaiting } from './machines';
import type { CircuitId, Outlet, Place } from './types';

const refuse = (reason: string): Result => ({ ok: false, reason });

export function setBreaker(biz: Business, id: CircuitId, on: boolean): Result {
  const { power } = biz.site;
  const breaker = power.breakers[id];
  const name = nameOfOutlet(id).toLowerCase();
  if (!power.has(id)) {
    return refuse(`there is no ${name} yet`);
  }
  if (breaker.closed === on) {
    return { ok: true };
  }
  const wait = ticksToLatch(breaker);
  if (on && wait > 0) {
    return refuse(`the breaker is still hot: it holds again in ${wait} s`);
  }
  breaker.closed = on;
  biz.first.note('power', `switched the ${name} ${on ? 'on' : 'off'} at its breaker`);
  cutDark(biz.machines);
  wakeWaiting(biz.machines);
  return { ok: true };
}

/** Where a thing is, for a sentence. */
function placeName(place: Place): string {
  if (isRackId(place)) {
    return `in the ${rackName(place)}`;
  }
  if (place === 'desk') {
    return 'at the desk';
  }
  return place === 'parts' ? 'in Parts' : `at its place (${placeSpec(place)?.name ?? place})`;
}

/** Why no cord reaches this outlet from here, or null. */
function outOfReach(biz: Business, place: Place, outlet: Outlet): string | null {
  const { power } = biz.site;
  if (power.offers(place, outlet)) {
    return null;
  }
  const name = nameOfOutlet(outlet).toLowerCase();
  if (outlet === 'battery') {
    return `there is no ${name} ${placeName(place)}`;
  }
  return power.has(outlet) ? `the ${name} has no outlet ${placeName(place)}` : `there is no ${name} yet`;
}

/** Moves the cord of a supply to another outlet. */
export function setFeed(biz: Business, at: { machine: number; supply: number; outlet: Outlet }): Result {
  const { power } = biz.site;
  const g = biz.machine(at.machine);
  if (!g) {
    return refuse('there is no such machine');
  }
  const m = consumerOf(g);
  const far = outOfReach(biz, m.place, at.outlet);
  if (far !== null) {
    return refuse(far);
  }
  if (power.feedOf(m, at.supply) === at.outlet) {
    return { ok: true };
  }
  if (g.powered && power.liveBays(m).every((bay) => bay === at.supply)) {
    return refuse(`this is the only cord with power: switch ${g.name} off first`);
  }
  power.feeds.set(g.id, { ...power.feeds.get(g.id), [at.supply]: at.outlet });
  return { ok: true };
}

/** Moves the cord of a battery supply: what hangs on it does not notice. */
export function setBatteryCircuit(biz: Business, rack: racksTypes.RackId, circuit: CircuitId): Result {
  const battery = biz.site.power.battery(rack);
  if (!battery) {
    return refuse(`there is no battery supply in the ${rackName(rack)}`);
  }
  const far = outOfReach(biz, rack, circuit);
  if (far !== null) {
    return refuse(far);
  }
  battery.circuit = circuit;
  return { ok: true };
}

export interface AirConOrder {
  on?: boolean | undefined;
  targetC?: number | undefined;
  circuit?: CircuitId | undefined;
}

export function setAirCon(biz: Business, { on, targetC, circuit }: AirConOrder): Result {
  const { airCon } = biz.site.climate;
  if (!airCon) {
    return refuse('there is no air conditioner yet');
  }
  if (targetC !== undefined && !(targetC >= TARGET_MIN_C && targetC <= TARGET_MAX_C)) {
    return refuse(`it can hold ${TARGET_MIN_C} to ${TARGET_MAX_C} °C`);
  }
  if (circuit !== undefined && !CIRCUITS.some((c) => c.id === circuit && biz.site.power.has(c.id))) {
    return refuse('there is no such circuit yet');
  }
  airCon.on = on ?? airCon.on;
  airCon.targetC = targetC === undefined ? airCon.targetC : Math.round(targetC);
  airCon.circuit = circuit ?? airCon.circuit;
  return { ok: true };
}
