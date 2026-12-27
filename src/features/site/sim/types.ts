// The shapes of the room's power and air (SITE.md).

/** `room`: the outlets the room has always had. `rack`: one outlet on the back wall, on a breaker of its own, once it is bought. */
export type CircuitId = 'room' | 'rack';

/** Where a thing stands: at the desk (the PCs, the half rack under it) or at the back wall (the full rack, the air conditioner). */
export type Place = 'desk' | 'wall';

export interface Breaker {
  closed: boolean;
  /** How warm the strip is: 0 cold, 1 what the full rating holds for ever. */
  heat: number;
}

/** One thing that takes power from a circuit. A machine with two supplies has a row for each. */
export interface Load {
  id: string;
  name: string;
  kind: 'machine' | 'gear' | 'air';
  watts: number;
  /** The machine, and which of its supplies this is. */
  machine?: number;
  supply?: number;
}

export type Loads = Record<CircuitId, Load[]>;

/** Where the cords of a machine come from. */
export interface Plugged {
  id: number;
  place: Place;
  /** Its good supplies, by bay. */
  supplies: readonly number[];
}

/** A machine as the wall sees it. */
export interface Consumer extends Plugged {
  name: string;
  watts: number;
}

export interface AirCon {
  on: boolean;
  targetC: number;
  circuit: CircuitId;
  /** The heat it moves now, and what it takes for that (W). */
  coolingW: number;
  drawW: number;
}
