// The refrigerant's round, by the work of the unit: its temperature and its pressure at eight places of the loop (`loopWay`). The gas is R32, as in the units of
// today. Pure.
import { OUTSIDE_C } from '@/features/site/sim/climate';

/** What the unit does: how much of its limit it moves (0 to 1), if its compressor can turn slowly (else it runs full or not at all), and the room's air. */
export interface Work {
  load: number;
  slow: boolean;
  roomC: number;
}

export interface Cycle {
  /** The eight places in turn: into the compressor, out of it, into the outside coil, where it is a liquid, at the valve, behind it, where it is all gas, back. */
  temps: readonly number[];
  coldC: number;
  warmC: number;
  /** Absolute pressures (bar) before and behind the compressor. */
  lowBar: number;
  highBar: number;
}

/** The pressure at which R32 boils at `c` (bar): right within 1 % from -20 to 40 °C. */
export const boilsAt = (c: number): number => Math.exp(10.827 - 2385 / (c + 273.15));

/**
 * The harder the coils work, the further their temperature is from the air's: the cold one 10 to 18 degrees under the room, the warm one 8 to 25 over the street.
 * The compressor lifts the heat over what is between them, so a slow one needs far less power for the same heat.
 */
export function cycleOf({ load, slow, roomC }: Work): Cycle {
  if (load <= 0) {
    const temps = Array.from({ length: 8 }, () => roomC);
    return { temps, coldC: roomC, warmC: OUTSIDE_C, lowBar: boilsAt(OUTSIDE_C), highBar: boilsAt(OUTSIDE_C) };
  }
  const hard = slow ? Math.max(0.2, load) : 1,
    coldC = roomC - (10 + 8 * hard),
    warmC = OUTSIDE_C + 8 + 17 * hard,
    hotC = warmC + 14 + 18 * hard;
  return {
    temps: [coldC + 6, hotC, hotC - 4, warmC, warmC - 5, coldC, coldC, coldC + 6],
    coldC,
    warmC,
    lowBar: boilsAt(coldC),
    highBar: boilsAt(warmC),
  };
}
