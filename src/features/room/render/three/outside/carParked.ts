// The parked cars (`cars.ts`): each model's in one mesh, sorted into cells of the ground, placed where the eye or the sun's shadow box holds
// them.
import { Sphere, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { CAR_R, holds, within } from './carCull';
import { fleetMesh, floats, must, paint, turned, upload } from './carInstances';
import type * as groundTypes from './groundseen';
import { GRID, rng } from './plan';
import type * as planTypes from './plan';

/** Up to which draw (0 to 1) a parked car is each of `MODELS` (`traffic.ts`): few cabs stand at a kerb. */
const PARKED = [0.3, 0.55, 0.7, 0.9, 0.93, 1] as const;

/** The parked cars are cut by cells of the ground this size (m): a cell out of the frustum skips its cars, one wholly in it takes them all. */
const PARK_CELL = 48;

/** A cell of parked cars: its ball (round its cars' balls) and its run of them in the mesh's list. */
interface Cell {
  ball: Sphere;
  from: number;
  to: number;
}

/** Parked cars in cells of the ground (`PARK_CELL`): the list sorted cell by cell, each car's turn (its cosine and sine), and the cells. */
export function parkCells(cars: readonly planTypes.Car[]): {
  cars: planTypes.Car[];
  turn: Float64Array;
  cells: Cell[];
} {
  const by = new Map<string, planTypes.Car[]>();
  for (const c of cars) {
    const key = `${Math.floor(c.x / PARK_CELL)},${Math.floor(c.z / PARK_CELL)}`;
    by.set(key, [...(by.get(key) ?? []), c]);
  }
  const out: planTypes.Car[] = [],
    cells: Cell[] = [];
  for (const run of by.values()) {
    let x = 0,
      z = 0;
    for (const c of run) {
      x += c.x;
      z += c.z;
    }
    const mid = new Vector3(x / run.length, CAR_R / 2, z / run.length);
    const r = Math.max(...run.map((c) => Math.hypot(c.x - mid.x, c.z - mid.z))) + CAR_R;
    cells.push({ ball: new Sphere(mid, r), from: out.length, to: out.length + run.length });
    out.push(...run);
  }
  return { cars: out, turn: Float64Array.from(out.flatMap((c) => [Math.cos(c.rot), Math.sin(c.rot)])), cells };
}

/** One model's parked cars: its mesh, its cars in cells, and which of them no eye ever sees (`groundseen.ts`). */
export type Still = { im: threeTypes.InstancedMesh; hidden: boolean[] } & ReturnType<typeof parkCells>;

/** The highest a parked car stands (m), a van's roof and a little more. */
const CAR_TOP = 4;
/** Whether no eye ever sees the car. */
const isHidden = (seen: groundTypes.GroundSeen | null, { x, z }: planTypes.Car): boolean =>
  seen?.hides({ x0: x - CAR_R, x1: x + CAR_R, z0: z - CAR_R, z1: z + CAR_R }, CAR_TOP) === true;

/** What the parked cars' meshes are made of: each model's geometry near, the far box, the cars' material; within `near` of the window, the full model. */
export interface Models {
  geos: threeTypes.BufferGeometry[];
  far: threeTypes.BufferGeometry;
  mat: threeTypes.Material;
  near: number;
  seen: groundTypes.GroundSeen | null;
}

/** The parked cars: each model's in one mesh, the box past `near` of the window as for a moving car, their lamps dark, casting their shadows. */
export function parkedMeshes(parked: readonly planTypes.Car[], { geos, far, mat, near, seen }: Models): Still[] {
  const byModel = geos.map((): planTypes.Car[] => []),
    boxed: planTypes.Car[] = [];
  for (const c of parked) {
    const full = Math.hypot(c.x - GRID.av0, c.z) < near;
    const q = rng(c.seed)(),
      model = Math.max(
        0,
        PARKED.findIndex((to) => q < to),
      );
    const list = full ? must(byModel[Math.min(model, geos.length - 1)]) : boxed;
    list.push(c);
  }
  const still: Still[] = [];
  for (const [k, all] of [...byModel, boxed].entries()) {
    if (all.length === 0) {
      continue;
    }
    const im = fleetMesh(geos[k] ?? far, mat, all.length);
    im.castShadow = true;
    im.receiveShadow = true;
    const cells = parkCells(all);
    still.push({ im, ...cells, hidden: cells.cars.map((c) => isHidden(seen, c)) });
  }
  return still;
}

/** What a placing of the parked cars sees: the eye's frustum (none: every car), the sun's shadow box, and whether the eye's clip drops a car. */
export interface Sight {
  seen: threeTypes.Frustum | undefined;
  also: threeTypes.Frustum | undefined;
  dropped: (car: planTypes.Car) => boolean;
}

/** Whether the frustum holds a car of a cell it stands to as `cut` (`within`). */
const takes = (f: threeTypes.Frustum | undefined, cut: number, car: planTypes.Car): boolean =>
  f !== undefined && cut >= 0 && holds(f, cut, car);

/** Place one model's parked cars that the sight holds, and send them. */
export function placeParked({ im, cars, hidden, turn, cells }: Still, { seen, also, dropped }: Sight): void {
  const a = floats(im.instanceMatrix),
    ca = floats(im.instanceColor);
  let k = 0;
  for (const { ball, from, to } of cells) {
    // (a car is placed when `seen` or `also` holds it: `also` is the sun's shadow box on a frame that draws the map)
    const cut = seen ? within(seen, ball) : 0,
      cutAlso = seen && also ? within(also, ball) : -1;
    if (cut < 0 && cutAlso < 0) {
      continue;
    }
    for (let i = from; i < to; i++) {
      const c = must(cars[i]),
        eye = hidden[i] !== true && takes(seen, cut, c);
      if (dropped(c) || (seen && !eye && !takes(also, cutAlso, c))) {
        continue;
      }
      turned(a, k, { x: c.x, z: c.z, c: must(turn[i * 2]), s: must(turn[i * 2 + 1]) });
      paint(ca, k++, c.colour);
    }
  }
  im.count = k;
  upload(im.instanceMatrix, 0, k);
  upload(must(im.instanceColor), 0, k);
}
