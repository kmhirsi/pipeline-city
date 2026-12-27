// The shapes of the room's power and air (SITE.md).

import type { PlaceId } from '@/worker/game/site/places';
import type { RackId, RackKind } from '@/worker/game/site/racks';
import type { AirModel } from './airUnits';

/** `room`: the outlets the room has always had. `rack`: one outlet on the back wall, on a breaker of its own, once it is bought. */
export type CircuitId = 'room' | 'rack';

/** Where a cord can go: into an outlet of a circuit, or into the battery supply of the rack that the thing stands in. */
export type Outlet = CircuitId | 'battery';

/** Where a thing gets its power: a server in its rack, a PC at its place in the room, and a PC in Parts nowhere. */
export type Place = RackId | PlaceId | 'parts';

export interface Breaker {
  closed: boolean;
  /** How warm the strip is: 0 cold, 1 what the full rating holds for ever. */
  heat: number;
}

/** The battery supply of a rack: what is in it, and what it does now. */
export interface Battery {
  /** The circuit that its own cord is in: what the player chose, else the nearest outlet of its rack. */
  circuit?: CircuitId;
  /** 0 to 1 of what it can hold now, and what it can hold now of its first capacity. */
  charge: number;
  health: number;
  /** It ran empty or carried too much, and gives nothing until the wall is back. */
  shut: boolean;
  /** What it takes from the wall, and what goes into its cells (under zero: what comes out of them), W. */
  wallW: number;
  storeW: number;
}

/** One thing that takes power. A machine with two supplies has a row for each. */
export interface Load {
  id: string;
  name: string;
  kind: 'machine' | 'gear' | 'air' | 'battery';
  watts: number;
  /** The machine, and which of its supplies this is. */
  machine?: number;
  supply?: number;
  /** A battery supply, or the gear of a rack: its rack. */
  rack?: RackId;
}

/** What each circuit gives, and what hangs on the battery supply of each rack. */
export type Loads = Record<CircuitId | RackKind, Load[]> & Record<`rack${number}`, Load[]>;

/** Where the cords of a machine come from. */
export interface Plugged {
  id: number;
  place: Place;
  /** Its good supplies with a cord in, by bay, and how big each is (W): they share the load by it. */
  supplies: readonly { bay: number; watts: number }[];
}

/** A machine as the wall sees it. */
export interface Consumer extends Plugged {
  name: string;
  watts: number;
}

export interface AirCon {
  model: AirModel;
  on: boolean;
  targetC: number;
  circuit: CircuitId;
  /** The heat it moves now, and what it takes for that (W). */
  coolingW: number;
  drawW: number;
}
