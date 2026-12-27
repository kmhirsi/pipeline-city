// The two looks of a tower cooler (tower.ts): the standard one, a stack of thin dark fins under a cover with a light line; and the twin, two towers of thick grey fins
// with a gap between them and one gold plate across. Both fill `STACK`, so their fans, their air and the room round them are the same.
import { TWIN } from '../../layout/towers';
import { STACK } from './plan';

interface TowerLook {
  /** The stacks of fins, from west to east: the west edge and the width of each. */
  stacks: readonly { x: number; w: number }[];
  /** How many fins a stack has, and how thick each is. */
  fins: number;
  thick: number;
  fin: number;
  cover: number;
  /** The gold plate over the stacks in place of the light lines. */
  plate: boolean;
  /** Each heat pipe: its place across the stacks, and how far from the middle it goes up. */
  pipes: readonly (readonly [number, number])[];
  /** The width of the aluminium block that the pipes run through. */
  block: number;
}

const GAP = 200,
  HALF = (STACK.w - GAP) / 2;

const SINGLE: TowerLook = {
  stacks: [{ x: STACK.x, w: STACK.w }],
  fins: 48,
  thick: 12,
  fin: 0x4e_53_60,
  cover: 0x1d_1e_22,
  plate: false,
  pipes: [
    [-270, 960],
    [-90, 640],
    [90, 800],
    [270, 480],
  ],
  block: 1000,
};
const DOUBLE: TowerLook = {
  stacks: [
    { x: STACK.x, w: HALF },
    { x: STACK.x + HALF + GAP, w: HALF },
  ],
  fins: 30,
  thick: 28,
  fin: 0x5e_62_69,
  cover: 0x33_36_3c,
  plate: true,
  pipes: [
    [-450, 960],
    [-235, 700],
    [235, 960],
    [450, 700],
  ],
  block: 1120,
};

export const towerLook = (visual: string): TowerLook => (visual === TWIN ? DOUBLE : SINGLE);
export type { TowerLook };
