// The room's light on the PCs at the walls, a frame at a time (`core/render/three/pclight.ts`): read from the light grid at the six sides of each case, at its foot and
// its top, with the back wall's two lamps. The desk and the bench have the light they always had: the probe's, and the window's stand-in.
import { Box3, Color, Vector3 } from 'three';
import { GRID_SIDES, roomGrid } from '@/core/render/three/lightgrid';
import type * as gridTypes from '@/core/render/three/lightgrid';
import { SIDES, lightPcs, packLight } from '@/core/render/three/pclight';
import type * as pclightTypes from '@/core/render/three/pclight';
import { boxOut } from '@/core/render/three/standview';
import { addLamps } from '@/features/room/render/three/backwall/lampsum';
import type { Standing } from '../far/husk';
import type { Machine3D } from '../machine3d';
import type { Held } from './held';
import { machinesOf } from './pcs';

/** The six ways, in the grid's order. */
const WAYS = [
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, -1, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
];
/** The light is read this far off the case (`OFF` of `lightgrid.ts`). */
const OFF = 1500,
  /** What stands out of the case (its feet, its plugs) is in its light too. */
  OUT = 600;
const MID = new Vector3(),
  HALF = new Vector3(),
  AT = new Vector3(),
  C = new Color(),
  BOX = new Box3(),
  SUM = new Uint32Array(SIDES);

/** Does the light of this PC come from the grid? */
export const atWall = ({ spot }: Pick<Standing, 'spot'>): boolean => spot.id !== 'desk' && spot.id !== 'bench';

/** The light that comes to a case with the box `box` in the room: the packed colours of its sides, each at the foot and at the top. */
export function lightOn(grid: gridTypes.LightGrid, box: Box3, out: Uint32Array): Uint32Array {
  box.getCenter(MID);
  box.getSize(HALF).multiplyScalar(0.5);
  for (let side = 0; side < GRID_SIDES; side++) {
    const n = WAYS[side] ?? MID;
    for (const top of [0, 1]) {
      AT.copy(n).multiply(HALF).add(MID).addScaledVector(n, OFF);
      AT.y = (top === 1 ? box.max.y : box.min.y) + n.y * OFF;
      grid.side(AT, side, C);
      addLamps(C, AT, n);
      out[2 * side + top] = packLight(C);
    }
  }
  return out;
}

/** The light of each PC, kept from one frame to the next. */
const lit = new WeakMap<Machine3D, pclightTypes.LitPc & { light: Uint32Array<ArrayBuffer> }>();

/** The light of a far PC goes with its copy of the model. */
function farLight({ far }: Held, grid: gridTypes.LightGrid | null): void {
  for (const [m, { model, slot }] of far.seats) {
    const at = grid && atWall(m) ? boxOut(m.spot.at, BOX.copy(m.caseBox)) : null;
    model.setLight(slot, grid && at ? lightOn(grid, at, SUM) : null);
  }
}

/** One frame: the PCs at the walls that draw in full take the light of their place. */
export function wallPcsStep(held: Held): void {
  const grid = roomGrid(),
    pcs = grid ? machinesOf(held).filter((m) => atWall(m) && m.root.visible) : [];
  farLight(held, grid);
  lightPcs(
    pcs.map((m) => {
      const x = lit.get(m) ?? { box: new Box3(), light: new Uint32Array(SIDES) };
      lit.set(m, x);
      boxOut(m.spot.at, x.box.copy(m.caseBox));
      if (grid) {
        lightOn(grid, x.box, x.light);
      }
      x.box.expandByScalar(OUT);
      return x;
    }),
  );
}
