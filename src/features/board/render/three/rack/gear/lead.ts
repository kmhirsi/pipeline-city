// One lead of the rack as data (docs/render/rack.md "The gear"): what it is, its way through the rack for the poses of the devices at its ends, and its plugs.
import type { Corner } from './bends';
import type { V3 } from './layout';

/** `rj45up`: the network plug whose lead leaves it upward. */
export type PlugKind = 'c13' | 'c14' | 'rj45' | 'rj45up' | 'optic' | 'wall' | 'none';
/** A plug in its socket: the middle of the mouth (mm, the rack's frame), the way out of it, and its up (a plug's latch is under it). */
export interface PlugAt {
  kind: PlugKind;
  tone: number;
  at: V3;
  out: V3;
  up: V3;
}
/** How the devices stand: each server's way out on its rails, the plugs of the switch and of the battery supply pulled (0 in, 1 out). */
export interface LeadPose {
  servers: readonly number[];
  switch: number;
  battery: number;
  /** Each server's cable arm (0 at its rear, 1 swung aside), and its leads: the power cords, the lower one first, and the network cable (0 in, 1 out). None given: all at home. */
  cords?: readonly { aside: number; off: readonly [number, number, number] }[];
}
interface LeadShape {
  /** Its corners (mm), each an arc (`bent`). The first and the last are where the plugs let go of it. */
  way: Corner[];
  plugs: [PlugAt, PlugAt];
}
export interface Lead {
  name: string;
  /** Its radius (mm) and the colour of its jacket. */
  r: number;
  tone: number;
  /** The radius that its middle line bends by (`bendOf`). */
  bend: number;
  fibre?: boolean;
  /** The server that it follows on its rails, or what else its ends hang on. */
  moves: number | 'switch' | 'battery' | null;
  shape: (pose: LeadPose) => LeadShape;
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Where the lead leaves a plug: how far off the mouth, along its way out or (the angled plug) to its side. */
const OUT = { c14: 44, rj45: 23, optic: 46, wall: 48.6, none: 0 } as const,
  C13 = { out: 12, side: 34 } as const;
/** The upright network plug: its lead leaves so far off the mouth and over its middle. */
export const RJ45_UP = { out: 7.5, up: 14 } as const;
/** The side that an angled plug's lead leaves to: up and out make it (`c13Plug`: along its x). */
const sideOf = ({ out: [ox, oy, oz], up: [ux, uy, uz] }: PlugAt): V3 => [
  uy * oz - uz * oy,
  uz * ox - ux * oz,
  ux * oy - uy * ox,
];
export function exitOf(p: PlugAt): V3 {
  if (p.kind === 'c13') {
    return add(add(p.at, p.out, C13.out), sideOf(p), C13.side);
  }
  return p.kind === 'rj45up' ? add(add(p.at, p.out, RJ45_UP.out), p.up, RJ45_UP.up) : add(p.at, p.out, OUT[p.kind]);
}

const soft = (x: number): number => x * x * (3 - 2 * x);
/** The plug pulled out of its socket by `u` (0 to 1): straight out first, then down a little, as a hand lets it hang. */
export const pulled = (p: PlugAt, u: number, { far = 36, drop = 26 }: { far?: number; drop?: number } = {}): PlugAt => {
  const first = Math.min(1, u * 1.8),
    then = Math.max(0, u * 1.8 - 0.8),
    at = add(p.at, p.out, far * soft(first));
  return { ...p, at: [at[0], at[1] - drop * soft(then), at[2]] };
};

const X: V3 = [1, 0, 0],
  Y: V3 = [0, 1, 0],
  REAR: V3 = [0, 0, -1];
export const WEST: V3 = [-1, 0, 0];
export const UP = Y,
  EAST = X,
  BACK = REAR,
  FRONT: V3 = [0, 0, 1],
  DOWN: V3 = [0, -1, 0];
