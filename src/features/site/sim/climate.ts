// The air of the room, and the air conditioner (SITE.md "The air"). All that the wall gives becomes heat in the room.

import { AMBIENT_C } from '../../board/sim/specs';
import { airUnit, drawOf } from './airUnits';
import type { AirCon } from './types';

/** The street, day and night: the simulator has no hour of the day. */
export const OUTSIDE_C = 20;
/** W per degree that the walls, the glass, the ceiling and the door let out. */
const WALLS_W_PER_C = 70;
/** What the building's own vent takes out of the room at the most (W). It keeps the room at `AMBIENT_C`. */
const BUILDING_W = 1100;
/** Its radiator, the other way. */
const RADIATOR_W = 1500;
/** J per degree: 50 m3 of air, and the furniture and the skin of the walls that warm with it. */
const ROOM_J_PER_C = 400_000;

/** The heat that the vent and the walls take together before the room gets warmer than `AMBIENT_C` (W). */
export const HELD_W = BUILDING_W + WALLS_W_PER_C * (AMBIENT_C - OUTSIDE_C);

/** The air conditioner closes the gap to its target over this many ticks. */
const AIR_EASE = 120;

export const TARGET_MIN_C = 18;
export const TARGET_MAX_C = 30;

/** From here on the machines say that the room is hot. */
export const HOT_ROOM_C = 29;

export class Climate {
  /** The temperature of the room: the air that every machine takes in. */
  airC = AMBIENT_C;
  /** The heat that came in at the last tick (W). */
  heatW = 0;
  /** What was left over and warmed the room at the last tick (W): under zero, the room got cooler. */
  warmingW = 0;
  /** The air conditioner, once it is bought. */
  airCon: AirCon | null = null;
  /** What the air conditioner has taken so far (W x ticks): the power bill reads it. */
  wattTicks = 0;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** The heat the air conditioner moves in this tick. The building helps down to `AMBIENT_C` and no further. */
function cooling({ airC, airCon }: Climate, gainW: number): number {
  if (!airCon) {
    return 0;
  }
  const vent = airC >= AMBIENT_C && airCon.targetC >= AMBIENT_C ? BUILDING_W : 0;
  return clamp(gainW - vent + (ROOM_J_PER_C * (airC - airCon.targetC)) / AIR_EASE, 0, airUnit(airCon.model).maxW);
}

/** Where the room settles if the heat stays as it is: `air` says that the air conditioner is on and has power. */
export function settlesC({ heatW, airCon }: Climate, air: boolean): number {
  const alone = AMBIENT_C + Math.max(0, heatW - HELD_W) / WALLS_W_PER_C;
  if (!air || !airCon) {
    return alone;
  }
  // The coldest that it can reach at its limit. Under `AMBIENT_C` the building's vent does not help it.
  const cold = OUTSIDE_C + (heatW - airUnit(airCon.model).maxW) / WALLS_W_PER_C;
  const best =
    cold < AMBIENT_C && airCon.targetC < AMBIENT_C ? cold : Math.max(AMBIENT_C, cold - BUILDING_W / WALLS_W_PER_C);
  return Math.min(alone, Math.max(airCon.targetC, best));
}

/** What a unit takes to hold `targetC` for as long as this heat comes in (W), and if it can. */
export function costOf(model: AirCon['model'], targetC: number, heatW: number): { drawW: number; holds: boolean } {
  const unit = airUnit(model);
  const free = WALLS_W_PER_C * (targetC - OUTSIDE_C) + (targetC >= AMBIENT_C ? BUILDING_W : 0);
  const work = { movedW: clamp(heatW - free, 0, unit.maxW), roomC: targetC };
  return { drawW: drawOf(unit, work), holds: heatW - free <= unit.maxW };
}

/** How fast the room warms now (degrees a minute). */
export const perMinuteC = ({ warmingW }: Climate): number => (warmingW * 60) / ROOM_J_PER_C;

/** One tick: `heatW` comes in, and `air` says that the air conditioner is on and has power. */
export function stepClimate(c: Climate, heatW: number, air: boolean): void {
  const was = c.airC;
  const gainW = heatW - WALLS_W_PER_C * (c.airC - OUTSIDE_C);
  const movedW = air ? cooling(c, gainW) : 0;
  const alone = c.airC + (gainW - movedW) / ROOM_J_PER_C;
  // The building brings the room to its own temperature: it cools up to its limit, and it heats, but not against an air conditioner that is set lower.
  const wantW = (alone - AMBIENT_C) * ROOM_J_PER_C;
  const lower = air && c.airCon !== null && c.airCon.targetC < AMBIENT_C;
  if (wantW > BUILDING_W) {
    c.airC = alone - BUILDING_W / ROOM_J_PER_C;
  } else if (lower && wantW < 0) {
    c.airC = alone;
  } else {
    c.airC = wantW < -RADIATOR_W ? alone + RADIATOR_W / ROOM_J_PER_C : AMBIENT_C;
  }
  c.heatW = heatW;
  c.warmingW = (c.airC - was) * ROOM_J_PER_C;
  if (c.airCon) {
    c.airCon.coolingW = movedW;
    c.airCon.drawW = air ? drawOf(airUnit(c.airCon.model), { movedW, roomC: was }) : 0;
    c.wattTicks += c.airCon.drawW;
  }
}
