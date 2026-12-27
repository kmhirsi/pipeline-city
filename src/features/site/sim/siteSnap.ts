// What the page sees of the room (`SnapSite`), once for the whole business.

import type { Business } from '@/worker/game/business';
import { AMBIENT_C } from '../../board/sim/specs';
import { strain, ticksToLatch, ticksToTrip } from './breaker';
import { CIRCUITS, continuousW, ratedW } from './circuits';
import { AIR_MAX_W, HELD_W, OUTSIDE_C } from './climate';
import { consumerOf } from './machines';
import { sumW } from './power';
import type { AirCon, CircuitId, Load } from './types';

interface SnapLoad extends Load {
  /** The circuits its cord reaches: one means that it cannot move. */
  outlets: CircuitId[];
}

interface SnapCircuit {
  id: CircuitId;
  name: string;
  amps: number;
  ratedW: number;
  /** What the wire may carry all day. */
  continuousW: number;
  /** It is in the room (the second one is bought). */
  owned: boolean;
  /** The breaker is on. */
  closed: boolean;
  /** The wire carries, or has just carried, more than it is made for all day. */
  warm: boolean;
  /** How near the breaker is to letting go, 0 to 1. */
  strain: number;
  watts: number;
  /** Ticks until it lets go at this load (null: it holds), and until a tripped one can be switched on again. */
  tripIn: number | null;
  latchIn: number;
  /** The hungriest first. */
  loads: SnapLoad[];
}

interface SnapPower {
  /** The power company has cut the wall: nothing has power. */
  cut: boolean;
  circuits: SnapCircuit[];
}

interface SnapClimate {
  airC: number;
  outsideC: number;
  /** The heat that comes in, and what the building takes out by itself at its normal temperature (W). */
  heatW: number;
  heldW: number;
  normalC: number;
  airCon: (AirCon & { maxW: number }) | null;
}

export interface SnapSite {
  power: SnapPower;
  climate: SnapClimate;
}

function outletsOf(biz: Business, load: Load): CircuitId[] {
  const { power } = biz.site;
  const g = load.machine === undefined ? undefined : biz.machine(load.machine);
  if (load.kind === 'gear') {
    return ['room'];
  }
  const place = g ? consumerOf(g).place : 'wall';
  return CIRCUITS.filter((c) => power.offers(place, c.id)).map((c) => c.id);
}

const withOutlets = (biz: Business, l: Load): SnapLoad => ({ ...l, outlets: outletsOf(biz, l) });

function circuitSnap(biz: Business, c: (typeof CIRCUITS)[number]): SnapCircuit {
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
    loads: power.loads[c.id].map((l) => withOutlets(biz, l)),
  };
}

export function siteSnap(biz: Business): SnapSite {
  const { climate } = biz.site;
  return {
    power: { cut: biz.room.powerCut, circuits: CIRCUITS.map((c) => circuitSnap(biz, c)) },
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
