// What stands at the desk's ends and by it (`tabletop.ts`): the notebook, the laptop, the chair.
import type { Group } from 'three';
import { deskChair } from '../chair3d';
import { Laptop } from '../laptop/laptop';
import { laptopSpot } from '../laptop/plan';
import { notebook } from '../props3d';
import { CHAIR_AT, DESK_D, NOTEBOOK_ASIDE } from '../roomplan';
import type { Build } from './types';

/** The notebook (A5) in front of the mouse. `kx`: the monitor's middle. */
export function deskPad(kx: number, ys: number): Group {
  const { dx, z, turn, k } = NOTEBOOK_ASIDE,
    pad = notebook({ x: kx + dx, deskY: ys, z }, turn);
  pad.scale.setScalar(k);
  return pad;
}

/** The laptop at the desk's west end; its charger's cord goes down the grommet. */
export function setLaptop({ room, R, ys }: Build, kx: number, grommet: { x: number; z: number }): void {
  room.laptop = new Laptop(laptopSpot(kx, ys), grommet);
  R.add(room.laptop.root);
}

/** The chair, pushed back from the desk west of the keyboard, turned away from it toward the bed as left after use. */
export function setChair({ R }: Build, kx: number): void {
  const chair = deskChair([kx + CHAIR_AT.dx, DESK_D + CHAIR_AT.out], CHAIR_AT.turn);
  chair.name = 'desk chair';
  R.add(chair);
}
