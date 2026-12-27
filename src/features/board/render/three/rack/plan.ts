// The measures of the rack and of what stands in it, in mm (docs/render/rack.md). One scale for all hardware: `MM` units a mm, as the PC's parts, so a stick or
// a fan is the same model in a server and in the PC. The rack's frame: x across from its middle, y up from the floor, z from its back to its front.
import { MM } from '../pcbkit3d';

/** A rack unit's height, and the pitch of the holes in it (from the unit's foot). */
export const UNIT = 44.45;
export const HOLES = [6.35, 22.225, 38.1] as const;
/** The square holes: their side, and how far their middles stand off the rack's middle (the 19 inch standard: 465 mm apart). */
export const HOLE = { side: 9.5, x: 232.55 } as const;

/**
 * What every rack has: its width over all, the first unit's foot over the floor, what is over the last unit; a post's flange (the part with the holes), its
 * web and its sheet.
 */
export const RACK = { w: 487, foot: 58, over: 24, flange: 18.5, web: 34, sheet: 2 } as const;
/** The full rack's light bars, on the outside of its front posts: the middle of the lens across, how far in front of the posts its light seems to come from (mm). */
export const BARS = { x: 245, lift: 80 } as const;
export const rackHeight = (units: number): number => RACK.foot + units * UNIT + RACK.over;
/** The foot of the unit `u` (the lowest is 1). */
export const unitY = (u: number): number => RACK.foot + (u - 1) * UNIT;

/** A device's front plate, ear to ear, and its sheet. */
export const EARS = { w: 482.6, t: 2 } as const;
/** A 2U server, its frame: x across from its middle, y up from its floor, z from its ears' back (0) to its rear (-`Chassis.d`). `w`: its chassis between the rails. */
export const SERVER = { w: 434, h: 2 * UNIT - 1.6, sheet: 1.2 } as const;
/** A server's chassis: how deep it is, and how far it comes out on its rails: clear of what is over it, so its lid can lift. All else is one server: the deep one has room for long cards behind its processors. */
export interface Chassis {
  d: number;
  pull: number;
}
export const CHASSIS = { short: { d: 400, pull: 420 }, deep: { d: 610, pull: 630 } } as const satisfies Record<
  string,
  Chassis
>;
/**
 * A rack's plan: its units and its depth over all. `rail`: the front flange's face, which the devices' ears stand on (their handles come out of it to the
 * rack's depth). `chassis`: the server that fits it. `free`: it stands free, so the strips and the cable duct hang beside its rear posts (`BESIDE`). The half
 * rack stands under the desk (`RACK_SPOT`), the full one at the wall.
 */
export interface RackPlan {
  units: number;
  d: number;
  rail: number;
  chassis: Chassis;
  free?: true;
  /** It stands on castors in place of levelling feet: the half rack rolls out from under the desk (`roll.ts`). */
  castors?: true;
}
export const RACKS = {
  half: { units: 9, d: 487, rail: 453, chassis: CHASSIS.short, castors: true },
  full: { units: 36, d: 700, rail: 666, chassis: CHASSIS.deep, free: true },
} as const satisfies Record<string, RackPlan>;
/**
 * What hangs beside the rear posts of a rack that stands free, seen from its front: the two upright power strips on the west side (A next to the post; their
 * middles across, their foot, their length, the plane of their outlets, which look to the rear), and the cable duct on the east side (its ends).
 */
export const BESIDE = {
  strips: { a: -273, b: -329, y: 58, len: 1600, z: 6 },
  duct: { x: [247, 309], y: [58, 1674], z: [4, 74] },
} as const;
/** The server's bays: two banks of eight, a bay's pitch and its height; the banks' west sides. */
export const BAYS = { n: 8, pitch: 16.4, y0: 6, y1: 81, x: [-209, -72] } as const;
/** From the front to the back in a server: the drive cage's back, the fans' middle, the board's front edge. */
export const DEPTHS = { cage: -108, fans: -131, board: -152 } as const;
/** The board: across, and from its front to its back. `x`: its west edge. */
export const BOARD = { x: -213, w: 305, d: 244 } as const;
/** A server supply: across, tall, long; its west side. Two stand one on the other. */
export const SUPPLY = { x: 138, w: 73.5, h: 40, d: 183 } as const;
/** The fan wall: its fans, their size, their pitch. */
export const FANS = { n: 5, size: 80, pitch: 84 } as const;

/** The first rack's devices, by their lowest unit. */
export const SERVERS_AT: readonly number[] = [4, 6];
export const PANEL_AT = 9;

/** mm to units. */
export const mm = (v: number): number => v * MM;
