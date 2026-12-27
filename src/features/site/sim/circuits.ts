// The two circuits of the room, and which of them has an outlet where (SITE.md "The circuits"). Data only.

import { CONTINUOUS } from './breaker';
import type { CircuitId, Outlet, Place } from './types';

interface CircuitSpec {
  id: CircuitId;
  name: string;
  amps: number;
  /** The places that have an outlet of it. */
  places: readonly Place[];
}

/** The mains (V). */
export const MAINS_V = 230;

export const CIRCUITS: readonly CircuitSpec[] = [
  { id: 'room', name: 'Room circuit', amps: 10, places: ['desk', 'half', 'full'] },
  { id: 'rack', name: 'Wall circuit', amps: 10, places: ['full'] },
];

export const isCircuit = (x: unknown): x is CircuitId => CIRCUITS.some((c) => c.id === x);
export const isOutlet = (x: unknown): x is Outlet => x === 'battery' || isCircuit(x);

export const nameOfOutlet = (id: Outlet): string => CIRCUITS.find((c) => c.id === id)?.name ?? 'Battery supply';

export const reaches = (place: Place, id: CircuitId): boolean =>
  CIRCUITS.some((c) => c.id === id && c.places.includes(place));

/** What the breaker is rated for (W), and what the wire may carry all day. */
export const ratedW = (c: Pick<CircuitSpec, 'amps'>): number => c.amps * MAINS_V;
export const continuousW = (c: Pick<CircuitSpec, 'amps'>): number => ratedW(c) * CONTINUOUS;
export const ampsOf = (watts: number): number => watts / MAINS_V;
