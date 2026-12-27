// What stands in a rack and where, for the gear and its cables (docs/render/rack.md "The gear"): each device by its lowest unit, and the points of the room that
// the leads go to. Pure data in mm, in the rack's frame (`plan.ts`: x across from its middle, y up from the floor, z from its rear to its front).
import { CHASSIS, PANEL_AT, RACKS, unitY } from '../plan';
import type * as planTypes from '../plan';
import type { Corner } from './bends';
import { DUCT, UPRIGHT } from './sizes';

export type V3 = readonly [x: number, y: number, z: number];

/** `strip`: the 1 unit power strip at the rear of its unit, so a blanking panel can close the same unit in front. */
export type GearKind = 'server' | 'panel' | 'switch' | 'battery' | 'blank' | 'bar' | 'strip';
export interface GearItem {
  unit: number;
  kind: GearKind;
  /** A server's, else the one that its rack is made for. */
  chassis?: planTypes.Chassis;
}
/**
 * A socket of the room: the middle of its face, and the way out of it. `via`: the corners of the lead between the rack and it. `plugged`: the plug in it is the
 * room's, and `at` is where the lead leaves that plug.
 */
export interface WallPoint {
  at: V3;
  out: V3;
  /** A wall plug's turn: its up in the socket (straight up when it is left out). */
  up?: V3;
  via?: readonly Corner[];
  plugged?: boolean;
}
export interface GearPlan {
  rack: planTypes.RackPlan;
  gear: readonly GearItem[];
  /** Where the leads leave to: the battery supply's (circuit A), strip B's own circuit (none in the half rack), and the network. */
  ways: { a: WallPoint; b: WallPoint | null; data: WallPoint };
}

/** The half rack under the desk: on the room's circuit, its network lead to the plate beside it. The wall is 22 mm behind it. */
export const HALF_PLAN: GearPlan = {
  rack: RACKS.half,
  gear: [
    { unit: 1, kind: 'battery' },
    { unit: 3, kind: 'strip' },
    { unit: 3, kind: 'blank' },
    { unit: 4, kind: 'server' },
    { unit: 6, kind: 'server' },
    { unit: 8, kind: 'switch' },
    { unit: PANEL_AT, kind: 'panel' },
  ],
  // (at `RACK_SPOT`: the free socket of the wall's plate, and the router's first jack on the shelf; the lead goes up the wall beside the one of the network)
  ways: {
    a: { at: [-327.4, 147.8, -3.7], out: [0, 0, 1] },
    b: null,
    data: {
      at: [-400.3, 1043.5, 39],
      out: [0, 0, 1],
      via: [
        [-299.6, 446, -17],
        [-299.6, 508, -17],
        [-299.6, 562, 20.7],
        [-299.6, 646, 20.7],
        [-380, 613, -13],
        [-438.3, 613, -15],
        [-438.3, 900, -15],
        [-410, 985, 118],
        [-400.3, 1043.5, 118],
      ],
    },
  },
};
/** The full rack at the wall: the battery at the foot, the servers at hand height, the network over them; its uplink goes into the duct from the cable ladder. */
export const FULL_PLAN: GearPlan = {
  rack: RACKS.full,
  gear: [
    { unit: 1, kind: 'battery' },
    ...[3, 4, 5, 6, 11].map((unit) => ({ unit, kind: 'blank' as const })),
    ...[7, 9].map((unit) => ({ unit, kind: 'server' as const, chassis: CHASSIS.short })),
    ...[12, 14, 16, 18].map((unit) => ({ unit, kind: 'server' as const })),
    { unit: 32, kind: 'switch' },
    { unit: 33, kind: 'bar' },
    { unit: 34, kind: 'panel' },
  ],
  // (at its place: two sockets of the triple outlet on the wall behind it, 31 cm off, and the duct that the ladder's cables come down in)
  ways: {
    a: { at: [387, 408.7, -292], out: [0, 0, 1] },
    b: { at: [372, 382.6, -292], out: [0, 0, 1], up: [-0.866, -0.5, 0] },
    data: { at: DUCT, out: [0, 1, 0] },
  },
};

/** The first device of a kind, or null. */
export const oneOf = (plan: GearPlan, kind: GearKind): GearItem | null =>
  plan.gear.find((g) => g.kind === kind) ?? null;
/** The name of a device's place in its rack. */
export const keyOf = ({ kind, unit }: GearItem): string => `${kind} ${unit}`;
/** The servers from the lowest up. */
export const serversOf = (plan: GearPlan): GearItem[] =>
  plan.gear.filter((g) => g.kind === 'server').toSorted((a, b) => a.unit - b.unit);
/** The servers that have leads to the panel, from the lowest: three each fill its 24 jacks. */
export const wiredOf = (plan: GearPlan): GearItem[] => serversOf(plan).slice(0, 8);
/** A device's foot over the floor: a server's by its rails, all else by its ears. */
export const seatOf = ({ unit, kind }: GearItem): number => unitY(unit) + (kind === 'server' ? 0.8 : 0.4);
export const chassisOf = (plan: GearPlan, g: GearItem): planTypes.Chassis => g.chassis ?? plan.rack.chassis;

/** The upright strips of a rack: their foot over the floor and their length; the half rack has none. */
export const uprightAt = (plan: GearPlan): { y: number; len: number } | null =>
  plan.ways.b ? { y: UPRIGHT.foot, len: UPRIGHT.len } : null;
