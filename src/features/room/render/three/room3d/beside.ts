// What stands at the desk's west end and by it (`tabletop.ts`): the notebook, the laptop while it is switched on, the chair.
import type { Group } from 'three';
import { deskChair } from '../chair3d';
import { Laptop } from '../laptop/laptop';
import { laptopOn, laptopSpot } from '../laptop/plan';
import { notebook } from '../props3d';
import { CHAIR_AT, DESK_D, LAPTOP_ROOM, NOTEBOOK_ASIDE } from '../roomplan';
import type { Build } from './types';

/** How far the felt mat's west end draws back for the laptop. */
export const matGives = (): number => (laptopOn() ? LAPTOP_ROOM.mat : 0);

/** The notebook west of the mat; where the laptop takes that place, a smaller one (A5) in front of the mouse. `kx`: the monitor's middle. */
export function deskPad(kx: number, ys: number): Group {
  if (!laptopOn()) {
    return notebook({ x: kx - 6540, deskY: ys, z: 10_000 }, 0.22);
  }
  const { dx, z, turn, k } = NOTEBOOK_ASIDE,
    pad = notebook({ x: kx + dx, deskY: ys, z }, turn);
  pad.scale.setScalar(k);
  return pad;
}

/** The laptop, if it is switched on; its charger's cord goes down the grommet. */
export function setLaptop({ room, R, ys }: Build, kx: number, grommet: { x: number; z: number }): void {
  if (laptopOn()) {
    room.laptop = new Laptop(laptopSpot(kx, ys), grommet);
    R.add(room.laptop.root);
  }
}

/** The chair, pushed back from the desk west of the keyboard, turned away from it toward the bed as left after use. */
export function setChair({ R }: Build, kx: number): void {
  const chair = deskChair([kx + CHAIR_AT.dx, DESK_D + CHAIR_AT.out], CHAIR_AT.turn);
  chair.name = 'desk chair';
  R.add(chair);
}
