// The air of the room, and the air conditioner (SITE.md "The air"). All that the wall gives becomes heat in the room.

import { AMBIENT_C } from '../../board/sim/specs';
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

/** A split unit of 12,000 BTU/h: the heat it moves at the most (W), what it moves for each watt, and its fans (W). Its compressor stands outside. */
export const AIR_MAX_W = 3500;
const AIR_GAIN = 3.7;
const AIR_FANS_W = 20;
/** It closes the gap to its target over this many ticks. */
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
  return clamp(gainW - vent + (ROOM_J_PER_C * (airC - airCon.targetC)) / AIR_EASE, 0, AIR_MAX_W);
}

/** One tick: `heatW` comes in, and `air` says that the air conditioner is on and has power. */
export function stepClimate(c: Climate, heatW: number, air: boolean): void {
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
  if (c.airCon) {
    c.airCon.coolingW = movedW;
    c.airCon.drawW = air ? AIR_FANS_W + movedW / AIR_GAIN : 0;
    c.wattTicks += c.airCon.drawW;
  }
}
