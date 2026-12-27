// Where a cable meets a server (docs/render/rack.md): the places of its inlets and its jacks, in mm in the server's own frame (`plan.ts`: x across from its
// middle, y up from its floor, z to its rear, which is at -`Chassis.d`). A plug goes in along +z. Pure data: the server's rear and the rack's cables read it.
import { SUPPLY } from './plan';
import type * as planTypes from './plan';

type V3 = readonly [x: number, y: number, z: number];

/** A supply's foot over the server's floor, and the inlet's middle in the supply (from its east side and from its foot). */
export const SUPPLY_Y = [2.4, 43.4] as const,
  INLET_AT = { x: 55, y: 22 } as const;
const JACK_Y = 13.8;

/** The mouths of a server: the lower and the upper supply's C14 inlet, the board's two network jacks, the management controller's own jack. */
export function serverPorts({ d }: Pick<planTypes.Chassis, 'd'>): { inlets: [V3, V3]; lan: [V3, V3]; management: V3 } {
  const inlet = (y: number): V3 => [SUPPLY.x + SUPPLY.w - INLET_AT.x, y + INLET_AT.y, -d - 0.6],
    jack = (x: number): V3 => [x, JACK_Y, -d - 1.2];
  return {
    inlets: [inlet(SUPPLY_Y[0]), inlet(SUPPLY_Y[1])],
    lan: [jack(-202), jack(-186)],
    management: jack(-164),
  };
}
