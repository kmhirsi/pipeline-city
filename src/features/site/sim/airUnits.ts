// The air conditioners that the shop sells: what each moves, what it takes for that, and what it costs. All their numbers are here (SITE.md "The air").
// Both are split units: the room's glass does not open, so a unit with a hose has no way to put its heat outside.

import { AMBIENT_C } from '../../board/sim/specs';

/** The ids are the shop's. */
export const AIR_MODELS = ['aircon1', 'aircon2'] as const;
export type AirModel = (typeof AIR_MODELS)[number];

export interface AirUnit {
  id: AirModel;
  name: string;
  price: number;
  description: string;
  /** The heat it moves out of the room at the most (W). */
  maxW: number;
  /** Its fans, and what else runs all the time (W). */
  fansW: number;
  /** The heat it moves for each watt of its compressor in a room of 25 °C: up to `easy` of its load, and at its full load. */
  gain: { low: number; full: number; easy: number };
}

/** A plain split unit of 3.5 kW, with its compressor outside. */
const SPLIT: AirUnit = {
  id: 'aircon1',
  name: 'Split air conditioner',
  price: 25_000,
  description:
    'A quiet unit for the back wall. Its compressor stands outside. It moves up to 3,500 W of heat, and takes 1 W for each 3.7 W.',
  maxW: 3500,
  fansW: 20,
  gain: { low: 3.7, full: 3.7, easy: 1 },
};

/**
 * An inverter split of the best class: its compressor runs slowly for hours instead of on and off, and then the same coils do the work with less pressure
 * between them. In a full room it frees about 200 W, which is one more server.
 */
const INVERTER: AirUnit = {
  id: 'aircon2',
  name: 'Inverter air conditioner',
  price: 140_000,
  description:
    'Its compressor changes its speed with the heat. At a low load it moves 8.5 W of heat for each watt, at its limit of 4,000 W it moves 4 W. It frees the power of one server.',
  maxW: 4000,
  fansW: 15,
  gain: { low: 8.5, full: 4, easy: 0.4 },
};

export const AIR_UNITS: readonly AirUnit[] = [SPLIT, INVERTER];

/** The one that the wall always had: a save that names no model has it. */
export const FIRST_MODEL: AirModel = SPLIT.id;

export const isAirModel = (x: unknown): x is AirModel => AIR_MODELS.some((id) => id === x);

export const airUnit = (id: AirModel): AirUnit => AIR_UNITS.find((u) => u.id === id) ?? SPLIT;

/** How much more it moves for a watt in a room that is one degree warmer: its compressor lifts the heat over a smaller step. */
const PER_DEGREE = 0.03;

/** Heat to move (W), from a room at `roomC`. */
interface Work {
  movedW: number;
  roomC: number;
}

/** The heat that it moves for each watt of its compressor at this work. */
export function gainAt({ gain: { low, full, easy }, maxW }: AirUnit, { movedW, roomC }: Work): number {
  const over = (movedW / maxW - easy) / Math.max(1e-9, 1 - easy);
  const lift = 1 + PER_DEGREE * (Math.min(35, roomC) - AMBIENT_C);
  return lift * (low + (full - low) * Math.min(1, Math.max(0, over)));
}

/** What it takes from its circuit for this work (W). */
export const drawOf = (unit: AirUnit, work: Work): number => unit.fansW + work.movedW / gainAt(unit, work);
