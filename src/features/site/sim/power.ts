// The wall of the room: its two circuits, their breakers and what is plugged into which (SITE.md "The circuits"). Pure: the machines come in as plain facts.

import { placeSpec } from '@/worker/game/site/places';
import type * as places from '@/worker/game/site/places';
import { isRackId } from '@/worker/game/site/racks';
import type * as rackTypes from '@/worker/game/site/racks';
import { gives, newBattery } from './battery';
import { COOL_HEAT, newBreaker, stepBreaker, WARM_HEAT } from './breaker';
import { CIRCUITS, ratedW } from './circuits';
import { flatTicks } from './output';
import type * as site from './types';

/** An empty list for each circuit, and for the battery supply of each rack. */
export const noLoads = (racks?: rackTypes.Racks): site.Loads => ({
  room: [],
  rack: [],
  half: [],
  full: [],
  ...Object.fromEntries(racks?.list.map((r) => [r.id, []]) ?? []),
});

export const sumW = (loads: readonly site.Load[]): number => loads.reduce((sum, l) => sum + l.watts, 0);

export class SitePower {
  /** The outlet on the back wall, with its own circuit, is bought. */
  wallCircuit = false;
  readonly breakers: Record<site.CircuitId, site.Breaker> = { room: newBreaker(), rack: newBreaker() };
  /** The outlet of each supply of a server, by the machine's id: only what the player has set. */
  readonly feeds = new Map<number, Record<number, site.Outlet>>();
  /** The state of each battery supply, by the id of the gear in the racks. */
  readonly batteries = new Map<number, site.Battery>();
  /** What each circuit and each battery supply gave at the last tick, the hungriest first. */
  loads: site.Loads = noLoads();
  /** The servers that lost power while they ran: they start by themselves when it is back. */
  readonly waiting = new Set<number>();
  /** The circuits whose wire is warm now. */
  readonly warm = new Set<site.CircuitId>();
  /** The last goal (`full.ts`): what the machines delivered since the last tick (`flatTicks`), and the part of the best flat that this is over the last minutes. */
  delivered = 0;
  part = 0;
  /** For how many ticks the room has been good enough, and the tick at which it reached the goal, or null. */
  held = 0;
  fullAt: number | null = null;

  /** `pcAt`: the place of a PC, null in Parts, undefined for a machine that is no PC. `wallCut`: the power company has cut the wall. */
  constructor(
    private readonly racks: rackTypes.Racks,
    private readonly room: {
      pcAt?: ((machine: number) => places.PlaceId | null | undefined) | undefined;
      wallCut: () => boolean;
    },
  ) {}

  /** A client has paid for this job: it counts for the last goal. */
  count(job: Parameters<typeof flatTicks>[0]): void {
    this.delivered += flatTicks(job);
  }

  /** Where a machine gets its power. A server that is in no rack is on the room circuit, as at the desk. */
  placeOf(machine: number): site.Place {
    const pc = this.room.pcAt?.(machine);
    return pc === undefined ? (this.racks.serverAt(machine)?.rack ?? 'desk') : (pc ?? 'parts');
  }

  /** The place in the room, by the table: a rack's own, or null for what waits in Parts. */
  spotOf(place: site.Place): places.PlaceId | null {
    if (isRackId(place)) {
      return this.racks.stands.get(place)?.place ?? null;
    }
    return place === 'parts' ? null : place;
  }

  has(id: site.CircuitId): boolean {
    return id === 'room' || this.wallCircuit;
  }

  /** The battery supply of the rack, or null with none in it. */
  battery(rack: site.Place): site.Battery | null {
    const gear = isRackId(rack) ? this.racks.gearOf(rack).find((g) => g.kind === 'battery') : undefined;
    if (!gear) {
      return null;
    }
    const known = this.batteries.get(gear.id) ?? newBattery();
    this.batteries.set(gear.id, known);
    return known;
  }

  /** The outlet is there, and a cord reaches it from this place. */
  offers(place: site.Place, id: site.Outlet): boolean {
    if (id === 'battery') {
      return this.battery(place) !== null;
    }
    const spot = this.spotOf(place);
    return this.has(id) && spot !== null && placeSpec(spot)?.circuits.includes(id) === true;
  }

  /** The circuit has power. */
  live(id: site.CircuitId): boolean {
    return this.has(id) && this.breakers[id].closed && !this.room.wallCut();
  }

  /** The circuit that the battery supply of a rack is plugged into. */
  batteryCircuit(rack: site.Place): site.CircuitId {
    const chosen = this.battery(rack)?.circuit;
    return chosen && this.offers(rack, chosen) ? chosen : this.nearest(rack);
  }

  /** An outlet at this place has power. In Parts nothing has. */
  gives(place: site.Place, id: site.Outlet): boolean {
    if (this.spotOf(place) === null) {
      return false;
    }
    if (id !== 'battery') {
      return this.live(id);
    }
    const battery = this.battery(place);
    return battery !== null && gives(battery, this.live(this.batteryCircuit(place)));
  }

  /**
   * Where a supply is plugged in: what the player chose, else strip A or B of its rack. Strip A (the first supply) is on the battery supply when there is one,
   * else on the circuit nearest to the rack; strip B is on the room circuit, so that at the back wall each server has a cord in both.
   */
  feedOf({ id, place }: Pick<site.Plugged, 'id' | 'place'>, supply: number): site.Outlet {
    const chosen = this.feeds.get(id)?.[supply];
    if (chosen && this.offers(place, chosen)) {
      return chosen;
    }
    return supply === 0 ? this.stripA(place) : 'room';
  }

  /** What strip A of a rack hangs on: the first supply of each server, and the switch. */
  stripA(place: site.Place): site.Outlet {
    return this.offers(place, 'battery') ? 'battery' : this.nearest(place);
  }

  /** The bays of the supplies that have power: they share what the machine takes. */
  liveBays(m: site.Plugged): number[] {
    return m.supplies.map((s) => s.bay).filter((bay) => this.gives(m.place, this.feedOf(m, bay)));
  }

  /** The machine has a supply, and none of them has power. */
  dark(m: site.Plugged): boolean {
    return m.supplies.length > 0 && this.liveBays(m).length === 0;
  }

  private nearest(place: site.Place): site.CircuitId {
    return this.offers(place, 'rack') ? 'rack' : 'room';
  }
}

/** The list that an outlet's loads go in. */
const listOf = (place: site.Place, outlet: site.Outlet): keyof site.Loads => {
  if (outlet !== 'battery') {
    return outlet;
  }
  return isRackId(place) ? place : 'half';
};

/** Puts a thing on an outlet: with no power there it takes nothing. */
export function plug(
  power: SitePower,
  out: site.Loads,
  { load, place, outlet }: { load: site.Load; place: site.Place; outlet: site.Outlet },
): void {
  out[listOf(place, outlet)]?.push(power.gives(place, outlet) ? load : { ...load, watts: 0 });
}

/** Shares the watts of a machine between its supplies that have power, each by its size. */
export function plugMachine(power: SitePower, m: site.Consumer, out: site.Loads): void {
  const live = power.liveBays(m);
  const all = m.supplies.filter((s) => live.includes(s.bay)).reduce((sum, s) => sum + s.watts, 0);
  for (const { bay, watts } of m.supplies) {
    const load: site.Load = {
      id: `machine${m.id}.${bay}`,
      name: m.supplies.length > 1 ? `${m.name}, supply ${bay + 1}` : m.name,
      kind: 'machine',
      watts: live.includes(bay) ? m.watts * (watts / all) : 0,
      machine: m.id,
      supply: bay,
    };
    plug(power, out, { load, place: m.place, outlet: power.feedOf(m, bay) });
  }
}

interface WallEvent {
  kind: 'trip' | 'warm';
  circuit: site.CircuitId;
  watts: number;
}

/** One tick of the breakers under these loads. Says what the player must hear of. */
export function stepWall(power: SitePower, loads: site.Loads): WallEvent[] {
  const events: WallEvent[] = [];
  for (const c of CIRCUITS) {
    const breaker = power.breakers[c.id];
    const watts = sumW(loads[c.id]);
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
  for (const list of Object.values(loads)) {
    list.sort((a, b) => b.watts - a.watts);
  }
  power.loads = loads;
  return events;
}
