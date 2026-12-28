// The small switch of a shelf (docs/render/rack.md "The gear"): its measures, its eight ports, and the leads from them round its side to the duct behind it.
// Pure, in mm, in its own frame: x across its front, y up from its foot, z out of its front.
import { SMALL_SWITCH } from '@/features/network/sim/rackswitch';
import { bendOf } from './bends';
import type * as bendsTypes from './bends';
import { FRONT, UP, exitOf } from './lead';
import type * as leadTypes from './lead';
import { DATA_R, TONES } from './rearlanes';

/** Its box. The face of its jacks stands `lip` out of it. */
export const SMALL = { w: 158, h: 24, d: 100, lip: 0.6 } as const;
/** The first port's middle, the pitch of the ports, and their height. */
const JACK = { x: -41.3, pitch: 14.1, y: 8.2 } as const;
/** The middle of the port `p` in its face: 0 is the one of its own uplink. */
export const smallPort = (p: number): readonly [x: number, y: number, z: number] => [
  JACK.x + p * JACK.pitch,
  JACK.y,
  SMALL.lip,
];
export const SMALL_PORTS = Array.from({ length: SMALL_SWITCH.copper.ports }, (_, p) => p);

/** How high over its foot the leads go back, and to where; then where they lie in to the duct; and where that one's face is. */
const OVER = { y: 40.8, z: -118 } as const,
  IN = { y: 12, z: -160, middle: 8, close: 0.4 } as const;
export const DUCT_Z = -256;

/** The cable in a port: from a PC, or (`link`) from the router or another switch. */
export interface SmallCable {
  port: number;
  link: boolean;
}
export interface SmallLead {
  look: { r: number; tone: number; bend: number };
  way: bendsTypes.Corner[];
  plug: leadTypes.PlugAt | null;
}

/** The lead of a cable: up out of its plug, back over the switch, and in to the duct, where all lie close together. */
function leadOf({ port, link }: SmallCable): SmallLead {
  const at = smallPort(port),
    tone = link ? TONES.house : TONES.lan,
    plug: leadTypes.PlugAt = { kind: 'rj45up', tone, at, out: FRONT, up: UP },
    [x, y, z] = exitOf(plug),
    lane = IN.middle + (x - IN.middle) * IN.close;
  return {
    look: { r: DATA_R, tone, bend: bendOf({ r: DATA_R }) },
    plug,
    way: [
      [x, y, z],
      [x, OVER.y, z],
      [x, OVER.y, OVER.z],
      [lane, IN.y, IN.z],
      [lane, IN.y, DUCT_Z],
    ],
  };
}

/** Where its power cord leaves its rear, and the cord's radius. */
export const SMALL_CORD = { x: 60, y: 12, r: 1.6, plug: 16 } as const;

/** All that goes from it to the duct: the leads of these cables, and its power cord. */
export const smallLeads = (cables: readonly SmallCable[]): SmallLead[] => {
  const { x, y, r, plug } = SMALL_CORD;
  return [
    ...cables.map((c) => leadOf(c)),
    {
      look: { r, tone: TONES.cord, bend: bendOf({ r }) },
      plug: null,
      way: [
        [x, y, -SMALL.d - plug],
        [x, y, DUCT_Z],
      ],
    },
  ];
};
