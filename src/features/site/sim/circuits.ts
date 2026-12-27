// The two circuits of the room (SITE.md "The circuits"). Which of them has an outlet where: the table of the places (`worker/game/site/places.ts`). Data only.

import { CONTINUOUS } from './breaker';
import type { CircuitId, Outlet } from './types';

interface CircuitSpec {
  id: CircuitId;
  name: string;
  amps: number;
}

/** The mains (V). */
export const MAINS_V = 230;

export const CIRCUITS: readonly CircuitSpec[] = [
  { id: 'room', name: 'Room circuit', amps: 10 },
  { id: 'rack', name: 'Wall circuit', amps: 10 },
];

export const isCircuit = (x: unknown): x is CircuitId => CIRCUITS.some((c) => c.id === x);
export const isOutlet = (x: unknown): x is Outlet => x === 'battery' || isCircuit(x);

export const nameOfOutlet = (id: Outlet): string => CIRCUITS.find((c) => c.id === id)?.name ?? 'Battery supply';

/** What the breaker is rated for (W), and what the wire may carry all day. */
export const ratedW = (c: Pick<CircuitSpec, 'amps'>): number => c.amps * MAINS_V;
export const continuousW = (c: Pick<CircuitSpec, 'amps'>): number => ratedW(c) * CONTINUOUS;
export const ampsOf = (watts: number): number => watts / MAINS_V;
