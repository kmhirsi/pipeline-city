// The places a PC has in the room: the first one's on the desk, which the layout's coordinates are of, and the second one's on the bench by the glass.
import { BENCH, CASE_Z, PC2_SPOT } from '@/features/room/render/three/roomplan';
import { CASE, DESK_Y } from '../../layout/layout';
import type { P3 } from './types';

/** The PC on the desk: the one that every game starts with. */
export const DESK_PC = 1;

/**
 * How far a PC on the bench stands from the desk's place (world): the case's west foot goes to the bench's place. Read it with the layout at the
 * PC's own tiers: a larger case has its foot lower in the layout.
 */
export const onBench = (): P3 => ({
  x: PC2_SPOT.x0 - CASE.x,
  y: DESK_Y - BENCH.top,
  z: PC2_SPOT.z0 - CASE_Z,
});

/** The place of the PC `id`: null on the desk. The layout is at its own tiers. */
export const placeOf = (id: number): P3 | null => (id === DESK_PC ? null : onBench());
