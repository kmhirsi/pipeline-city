// The room's power and its air as the page sees them: two parts of `SnapSite` (`worker/game/typesSite.ts`).

import type { RackId } from '@/worker/game/site/racks';
import type { GoalNeeds } from './full';
import type { AirCon, CircuitId, Load, Outlet } from './types';

export interface SnapLoad extends Load {
  /** Where its cord can go: one outlet means that it cannot move. */
  outlets: Outlet[];
}

export interface SnapCircuit {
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

/** The battery supply of a rack. */
export interface SnapBattery {
  rack: RackId;
  /** The circuit its cord is in, and the ones that its cord reaches. */
  circuit: CircuitId;
  circuits: CircuitId[];
  /** On the wall's power; on it and filling its cells; carried by its cells; dark. */
  mode: 'line' | 'charging' | 'battery' | 'off';
  /** 0 to 1; `health`: of its first capacity. */
  charge: number;
  health: number;
  /** The cells are to be replaced. */
  worn: boolean;
  /** What hangs on it takes, and what it can carry at the most. */
  watts: number;
  maxW: number;
  /** How long its cells carry this load, in ticks: null with no load. */
  leftIn: number | null;
  loads: SnapLoad[];
}

/** A power strip at the rear of a rack: A feeds the first supply of each server, B the second. */
export interface SnapStrip {
  amps: number;
  /** None of its cords has power. */
  dark: boolean;
}

/** A circuit that would not hold one more machine, and what it has free when all the machines that run are at work (W). */
export interface PowerShort {
  circuit: string;
  freeW: number;
}

export interface SnapPower {
  /** The power company has cut the wall. */
  cut: boolean;
  /** The machines for sale that there is no power for: `copy` (one more like the one in view) or the offer's id. */
  short?: Record<string, PowerShort>;
  /**
   * The last goal (`full.ts`): the part of the best flat that the room does now (the player sees it after the end only), what the goal still needs, how many of
   * the last minutes in a row brought a profit and how many it takes, and the tick at which it was reached, or null. Absent while there is no rack and the goal is far.
   */
  full?: { part: number; needs: GoalNeeds; minutes: number; goalMinutes: number; at: number | null };
  circuits: SnapCircuit[];
  batteries: SnapBattery[];
  strips: Partial<Record<RackId, { a: SnapStrip; b: SnapStrip }>>;
}

export interface SnapAirCon extends AirCon {
  name: string;
  /** The heat it can move at the most, and what it moves for each watt that it takes now (0: it moves none). */
  maxW: number;
  gain: number;
  /** Its circuit gives power. */
  live: boolean;
}

export interface SnapClimate {
  airC: number;
  outsideC: number;
  /** The heat that comes in, and what the building takes out by itself at its normal temperature (W). */
  heatW: number;
  heldW: number;
  normalC: number;
  /** What was left over and warms the room now (W, under zero: it gets cooler), how fast that is, and where the room settles with this heat. */
  warmingW: number;
  perMinuteC: number;
  settlesC: number;
  airCon: SnapAirCon | null;
}
