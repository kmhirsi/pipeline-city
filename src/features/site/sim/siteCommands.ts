// What the player does at the breaker panel and with the remote control (SITE.md "The panel").

import type { Business } from '@/worker/game/business';
import type { Result } from '@/worker/game/types';
import { ticksToLatch } from './breaker';
import { CIRCUITS, nameOfCircuit } from './circuits';
import { TARGET_MAX_C, TARGET_MIN_C } from './climate';
import { consumerOf, cutDark, wakeWaiting } from './machines';
import type { CircuitId } from './types';

const refuse = (reason: string): Result => ({ ok: false, reason });

export function setBreaker(biz: Business, id: CircuitId, on: boolean): Result {
  const { power } = biz.site;
  const breaker = power.breakers[id];
  const name = nameOfCircuit(id).toLowerCase();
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
  if (on && !biz.room.powerCut) {
    wakeWaiting(biz.machines);
  } else {
    cutDark(biz.machines);
  }
  return { ok: true };
}

/** Moves the cord of a supply to another circuit. */
export function setFeed(biz: Business, at: { machine: number; supply: number; circuit: CircuitId }): Result {
  const { power } = biz.site;
  const g = biz.machine(at.machine);
  if (!g) {
    return refuse('there is no such machine');
  }
  const m = consumerOf(g);
  if (!power.offers(m.place, at.circuit)) {
    return refuse(
      power.has(at.circuit)
        ? `the ${nameOfCircuit(at.circuit).toLowerCase()} has no outlet at the desk`
        : `there is no ${nameOfCircuit(at.circuit).toLowerCase()} yet`,
    );
  }
  if (power.feedOf(m, at.supply) === at.circuit) {
    return { ok: true };
  }
  if (g.powered && power.liveSupplies(m).every((s) => s === at.supply)) {
    return refuse(`this is the only cord with power: switch ${g.name} off first`);
  }
  power.feeds.set(g.id, { ...power.feeds.get(g.id), [at.supply]: at.circuit });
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
