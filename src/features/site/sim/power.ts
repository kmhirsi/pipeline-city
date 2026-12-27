// The wall of the room: its two circuits, their breakers and what is plugged into which (SITE.md "The circuits"). Pure: the machines come in as plain facts.

import { COOL_HEAT, newBreaker, stepBreaker, WARM_HEAT } from './breaker';
import { CIRCUITS, ratedW, reaches } from './circuits';
import type { Breaker, CircuitId, Consumer, Load, Loads, Place, Plugged } from './types';

export const noLoads = (): Loads => ({ room: [], rack: [] });

export const sumW = (loads: readonly Load[]): number => loads.reduce((sum, l) => sum + l.watts, 0);

export class SitePower {
  /** The outlet on the back wall, with its own circuit, is bought. */
  wallCircuit = false;
  readonly breakers: Record<CircuitId, Breaker> = { room: newBreaker(), rack: newBreaker() };
  /** The circuit of each supply of a machine at the back wall, by the machine's id: only what the player has set. */
  readonly feeds = new Map<number, Record<number, CircuitId>>();
  /** What each circuit gave at the last tick, the hungriest first. */
  loads: Loads = noLoads();
  /** The servers that lost power while they ran: they start by themselves when it is back. */
  readonly waiting = new Set<number>();
  /** The circuits whose wire is warm now. */
  readonly warm = new Set<CircuitId>();

  has(id: CircuitId): boolean {
    return id === 'room' || this.wallCircuit;
  }

  /** The circuit is there, and it has an outlet at this place. */
  offers(place: Place, id: CircuitId): boolean {
    return this.has(id) && reaches(place, id);
  }

  live(id: CircuitId): boolean {
    return this.has(id) && this.breakers[id].closed;
  }

  /** Where a supply is plugged in: what the player chose, else the outlet of the place that is freest from the start. */
  feedOf({ id, place }: Pick<Plugged, 'id' | 'place'>, supply: number): CircuitId {
    return this.offers(place, 'rack') ? (this.feeds.get(id)?.[supply] ?? 'rack') : 'room';
  }

  /** The supplies of a machine that have power: they share what it takes. */
  liveSupplies(m: Plugged): number[] {
    return m.supplies.filter((supply) => this.live(this.feedOf(m, supply)));
  }

  /** The machine has a supply, and none of them has power. */
  dark(m: Plugged): boolean {
    return m.supplies.length > 0 && this.liveSupplies(m).length === 0;
  }
}

/** Shares the watts of a machine between its supplies that have power. */
export function plugMachine(power: SitePower, m: Consumer, out: Loads): void {
  const live = power.liveSupplies(m);
  for (const supply of m.supplies) {
    out[power.feedOf(m, supply)].push({
      id: `machine${m.id}.${supply}`,
      name: m.supplies.length > 1 ? `${m.name}, supply ${supply + 1}` : m.name,
      kind: 'machine',
      watts: live.includes(supply) ? m.watts / live.length : 0,
      machine: m.id,
      supply,
    });
  }
}

interface WallEvent {
  kind: 'trip' | 'warm';
  circuit: CircuitId;
  watts: number;
}

/** One tick of the breakers under these loads. Says what the player must hear of. */
export function stepWall(power: SitePower, loads: Loads): WallEvent[] {
  const events: WallEvent[] = [];
  for (const c of CIRCUITS) {
    const breaker = power.breakers[c.id];
    const watts = sumW(loads[c.id]);
    loads[c.id].sort((a, b) => b.watts - a.watts);
    if (stepBreaker(breaker, watts / ratedW(c))) {
      power.warm.delete(c.id);
      events.push({ kind: 'trip', circuit: c.id, watts });
    } else if (breaker.closed && breaker.heat > WARM_HEAT && !power.warm.has(c.id)) {
      power.warm.add(c.id);
      events.push({ kind: 'warm', circuit: c.id, watts });
    } else if (breaker.heat < COOL_HEAT) {
      power.warm.delete(c.id);
    }
  }
  power.loads = loads;
  return events;
}
