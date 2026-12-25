// The Swiss mains plugs (machine3d.ts, the mains cords): a real type 12 plug in a real type 13 recess of a triple socket, on the room's wall and on the studio's.
import { hexNum } from '../../skins';
import { seatPlug } from '../cablerig3d';
import { swissEngage, swissPlug, swissReal } from '../plugs3d';
import { MM as WALL_MM } from '../studiowall3d';
import type { CableRig, Look, Seat } from './types';

/** The mains plug, turned as the socket of the pinwheel it goes into. */
export const wallModel =
  (cord: Look, seat: Seat, roll: number): CableRig['model'] =>
  () => {
    const fit = swissReal(cord.r, hexNum(cord.base));
    return seatPlug(seat, swissPlug(fit), roll);
  };

/** How far the plug goes in. */
export const wallEngage = (): CableRig['engage'] => swissEngage(WALL_MM);
