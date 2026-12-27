// What stands in a rack, as a plain list (docs/render/rack.md): each device by its lowest unit. The simulator's `site.rack` maps to it. Pure data.
import { CHASSIS, PANEL_AT, SERVERS_AT } from './plan';
import type * as planTypes from './plan';

export type GearKind = 'server' | 'patch' | 'switch' | 'battery' | 'blank';
/** A device: its lowest unit (1 is the rack's foot). `chassis`: a server's, else the one its rack is made for (the full rack takes both). */
export interface Gear {
  unit: number;
  kind: GearKind;
  chassis?: planTypes.Chassis;
  /** The game's machine that this server is. */
  machine?: number;
}

/** How many units each takes. */
export const GEAR_UNITS: Readonly<Record<GearKind, number>> = { server: 2, patch: 1, switch: 1, battery: 2, blank: 1 };

/** The half rack as the dev views show it: the battery at the foot, two servers, the network over them. */
export const HALF_GEAR: readonly Gear[] = [
  { unit: 1, kind: 'battery' },
  { unit: 3, kind: 'blank' },
  ...SERVERS_AT.map((unit) => ({ unit, kind: 'server' as const })),
  { unit: PANEL_AT - 1, kind: 'switch' },
  { unit: PANEL_AT, kind: 'patch' },
];
/** The full rack as the dev views show it: the battery at the foot, six servers at hand height, the network over them, blank plates that hold the air back. */
export const FULL_GEAR: readonly Gear[] = [
  { unit: 1, kind: 'battery' },
  ...[3, 4, 5, 6].map((unit) => ({ unit, kind: 'blank' as const })),
  ...[7, 9].map((unit) => ({ unit, kind: 'server' as const, chassis: CHASSIS.short })),
  ...[12, 14, 16, 18].map((unit) => ({ unit, kind: 'server' as const })),
  { unit: 11, kind: 'blank' },
  { unit: 32, kind: 'switch' },
  { unit: 34, kind: 'patch' },
];
/** Two servers and nothing else: what the preview and the contact sheet show of a rack. */
export const PAIR_GEAR: readonly Gear[] = SERVERS_AT.map((unit) => ({ unit, kind: 'server' as const }));
