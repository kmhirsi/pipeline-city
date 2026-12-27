// The cable arm let go of its server (docs/render/rack.md "The cable arm"): it swings away about its pivot on the rack, so that a supply can come out. The way of
// the arm itself, and of the leads on it, is `gear/arm.ts`; a lead that follows the arm turns by the same sum. Pure, in the frame of `gear/arm.ts`.
import { ARM } from './gear/arm';

/** How far it swings (rad). */
export const ASIDE = 1.35;

/** A point (x, z) of the arm, with the arm `u` aside (0 on the server, 1 swung away). */
export function swung([x, z]: readonly [number, number], u: number): [x: number, z: number] {
  const a = -ASIDE * u,
    [dx, dz] = [x - ARM.x, z - ARM.outer];
  return [ARM.x + dx * Math.cos(a) - dz * Math.sin(a), ARM.outer + dx * Math.sin(a) + dz * Math.cos(a)];
}
