// A draw of the moving cars (`cars.ts`): lane by lane the stretch in view, each car there its shadow, its pools of light at night, and its
// body, the full model near the eye and the box past it.
import type * as threeTypes from 'three';
import { CAR_R, HEAVY_R, POOL_R, SHADE_R, ownAvenue, reach } from './carCull';
import { floats, must, paint, stretch, turned } from './carInstances';
import type * as carInstancesTypes from './carInstances';
import { heading } from './plan';
import { HEAVIES, MODELS, isHeavy } from './traffic';
import type * as trafficTypes from './traffic';

/**
 * At Low, every moving car within this distance of the window (m) drives, and every car in a lane of the avenue the window looks down
 * (`ownAvenue`): the lanes the window shows keep High's traffic. The rest: the fleet's share.
 */
export const FULL_LOW = 300;

/**
 * A car's share key in [0, 1): a hash of its lane and its place in the lane, so it is the same on every frame and does not depend on the
 * other cars. A far car drives at a share `s` when `share < s`; the lanes and places are fixed for the traffic's life.
 */
export function share(lane: number, place: number): number {
  let h = Math.imul(lane + 1, 0x9e_37_79_b1) ^ Math.imul(place + 1, 0x85_eb_ca_77);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c_1b_3c_6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x29_7a_2d_39);
  h ^= h >>> 15;
  return (h >>> 0) / 4_294_967_296;
}

/** A moving car's stretch along the route, m: round its body (`BODY`), and round its shadow and pools (`AROUND`); a heavy's (`_H`, wider). */
const AROUND = [0, 0],
  BODY = [0, 0],
  AROUND_H = [0, 0],
  BODY_H = [0, 0];

/** The car the far box and the shadow are made for (m): its length, its width, its glass's top. */
const BOX = { len: 4.5, wide: 1.78, tall: 1.42 } as const;

/** A heavy's own (`HEAVIES`), or none for a car. */
const heavyOf = (car: trafficTypes.Mover): (typeof HEAVIES)[number] | undefined =>
  isHeavy(car.model) ? HEAVIES[car.model - MODELS.length] : undefined;

const outside = (m: number, [from, to]: number[]): boolean => m < must(from) || m > must(to);

/** What the moving cars are drawn into, and how much of them the fleet draws. */
export interface Moving {
  traffic: trafficTypes.Traffic;
  near: readonly threeTypes.InstancedMesh[];
  far: threeTypes.InstancedMesh;
  pools: threeTypes.InstancedMesh;
  shades: threeTypes.InstancedMesh;
  /** How many shadows come first, the parked cars'. */
  parked: number;
  scale: number;
  /** Past this (m) from the eye a car is the far box. */
  range: number;
  /** Whether a car standing at x, `d2` m² from the eye, is past the clip. */
  clipped: (x: number, d2: number) => boolean;
}

/** One draw: where the eye stands, its frustum (none: every car), and whether it is night. */
export interface Frame {
  eye: { x: number; z: number };
  seen: threeTypes.Frustum | undefined;
  night: boolean;
}

/** A lane in this draw: its number, its route and cars, the traffic's phase on it, its heading's cosine and sine, and whether it is the window's avenue. */
interface Lane {
  index: number;
  route: trafficTypes.Route;
  cars: readonly trafficTypes.Mover[];
  phase: number;
  turn: { c: number; s: number };
  own: boolean;
  /** The moving cars drawn before this lane's. */
  first: number;
}

/** A moving car of a lane at its place in it, and where it stands this draw. */
interface Spot {
  car: trafficTypes.Mover;
  place: number;
  at: carInstancesTypes.Pose;
}

/**
 * The first car of a lane that may be in a stretch ending at `to`.
 * (the lane runs front first, so `was` and `s` fall: a car is drawn between the two, so the first that may be in the stretch is the first
 * whose step began short of its far end, and once a car's step ends short of its near end, so do those of all behind it)
 */
function firstWithin(cars: readonly trafficTypes.Mover[], to: number): number {
  let k = 0;
  for (let hi = cars.length; k < hi;) {
    const mid = (k + hi) >> 1,
      c = must(cars[mid]);
    if (c.was - c.len / 2 > to) {
      k = mid + 1;
    } else {
      hi = mid;
    }
  }
  return k;
}

/**
 * A car's body: the full model near the eye, the box past it, with its paint and its lamps. A heavy near is its form of the last mesh
 * (`heavyModel.ts`, by its `pick`); far off, the box stretched to its size, in its off-white.
 */
function body({ near, far, range }: Moving, eye: Frame['eye'], { car, at }: Spot): void {
  const ox = at.x - eye.x,
    oz = at.z - eye.z,
    heavy = heavyOf(car),
    close = ox * ox + oz * oz < range * range;
  const carMesh = (): threeTypes.InstancedMesh | undefined =>
    heavy ? near.at(-1) : near[Math.min(car.model, near.length - 2)];
  const im = close ? must(carMesh()) : far;
  const k = im.count++,
    a = floats(im.instanceMatrix);
  turned(a, k, at);
  floats(im.geometry.getAttribute('pick'))[k] = heavy && close ? car.model - MODELS.length : 0;
  if (heavy && !close) {
    stretch(a, k, [heavy.len / BOX.len, heavy.tall / BOX.tall, heavy.wide / BOX.wide]);
  }
  paint(floats(im.instanceColor), k, heavy && !close ? -1 : car.colour);
  lamps(floats(im.geometry.getAttribute('lit')), k, car);
}

/** A moving car's lamps: its head lamps lit, its brake lamps by its braking. */
function lamps(lit: Float32Array, k: number, car: trafficTypes.Mover): void {
  lit[k * 2] = 1;
  lit[k * 2 + 1] = car.brake ? 1 : 0;
}

/**
 * Whether the fleet leaves out the car at a place of a lane.
 * (a fleet of a share: a car drives when its own key (`share`, by lane and place in it) is under the scale, so a car's bit does not move
 * when its neighbours enter or leave the view; a car within `FULL_LOW` of the window always drives, and one in a lane of the window's avenue
 * (`own`: the near block hides that avenue to about 350 m, so the lanes the window shows are past `FULL_LOW`))
 */
function leftOut(m: Moving, eye: Frame['eye'], { lane, place, at }: Spot & { lane: Lane }): boolean {
  const d2 = (at.x - eye.x) ** 2 + (at.z - eye.z) ** 2;
  if (m.scale < 1 && !lane.own && d2 >= FULL_LOW ** 2 && share(lane.index, place) >= m.scale) {
    return true;
  }
  // (past the clip: not drawn, and not counted, as if it were off the road; the drive count above is already set)
  return m.clipped(at.x, d2);
}

/** Draw the cars of a lane that are in view, the shadows from the `n`th moving car on; the count of moving cars after them. */
function driveLane(m: Moving, { eye, night }: Frame, lane: Lane): number {
  const { route, cars } = lane,
    sa = floats(m.shades.instanceMatrix),
    pa = floats(m.pools.instanceMatrix),
    pl = floats(m.pools.geometry.getAttribute('lit')),
    reaches = floats(m.pools.geometry.getAttribute('pick'));
  let count = lane.first;
  // (the heavies' stretches hold the cars': the lane is walked over them, each car tested on its own)
  for (let q = firstWithin(cars, must(AROUND_H[1])); q < cars.length; q++) {
    const c = must(cars[q]);
    if (c.s - c.len / 2 < must(AROUND_H[0])) {
      break;
    }
    const along = m.traffic.front(c, lane.phase) - c.len / 2,
      heavy = heavyOf(c);
    if (outside(along, heavy ? AROUND_H : AROUND)) {
      continue;
    }
    const at = { x: route.x + route.dx * along, z: route.z + route.dz * along, ...lane.turn };
    if (leftOut(m, eye, { car: c, lane, place: q, at })) {
      continue;
    }
    turned(sa, m.parked + count, at);
    if (heavy) {
      stretch(sa, m.parked + count, [heavy.len / BOX.len, 1, heavy.wide / BOX.wide]);
    }
    if (night) {
      turned(pa, count, at);
      lamps(pl, count, c);
      reaches[count] = heavy ? (heavy.len - BOX.len) / 2 : 0;
    }
    count++;
    if (!outside(along, heavy ? BODY_H : BODY)) {
      body(m, eye, { car: c, place: q, at });
    }
  }
  return count;
}

/** Draw every lane's cars in view; the count of moving cars drawn (their shadows follow the parked cars', their pools at night from the first). */
export function driveCars(m: Moving, frame: Frame): number {
  const tr = m.traffic,
    { seen, night } = frame;
  let n = 0;
  for (const [index, route] of tr.routes.entries()) {
    const cars = must(tr.lanes[index]);
    const r = night ? POOL_R : SHADE_R;
    reach(route, seen, { y: 0, r: r + HEAVY_R, out: AROUND_H });
    if (cars.length === 0 || must(AROUND_H[0]) > must(AROUND_H[1])) {
      continue;
    }
    reach(route, seen, { y: 0, r, out: AROUND });
    reach(route, seen, { y: CAR_R / 2, r: CAR_R, out: BODY });
    reach(route, seen, { y: CAR_R / 2, r: CAR_R + HEAVY_R, out: BODY_H });
    const rot = heading(route.dx, route.dz);
    const turn = { c: Math.cos(rot), s: Math.sin(rot) };
    const lane: Lane = { index, route, cars, phase: tr.phase(index), turn, own: ownAvenue(route), first: n };
    n = driveLane(m, frame, lane);
  }
  return n;
}
