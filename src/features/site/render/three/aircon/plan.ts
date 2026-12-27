// Where the air conditioner's parts stand, in mm (SITE.md "The air conditioner in 3D"). The frame is the unit's own, as the viewer sees it from the room: x to the
// right from its middle, y up from its foot, z out of the wall. What stands outside has a z under 0. Pure: no Three.
import type { AirModel } from '@/features/site/sim/airUnits';

export type P3 = readonly [number, number, number];
/** A point of the unit's side: its z and its y. */
export type Side = readonly [number, number];

export interface Form {
  w: number;
  h: number;
  d: number;
  /** One long flap at the outlet, or two. */
  flaps: 1 | 2;
  /** The front is dark glass, not a white panel. */
  glass: boolean;
  /** The display: its middle on the front, and its size. */
  display: { x: number; y: number; w: number; h: number };
}

/** The builders work at the machines' scale (23 units a mm); the unit stands at the room's (18.7). */
export const SCALE = 18.7 / 23;
/** The white of its plastic. */
export const PAPER = 0xdf_e1_e4;

/** The two bodies. The side below is drawn for the first; the other is a little flatter (`sized`). */
export const FORMS: Readonly<Record<AirModel, Form>> = {
  aircon1: { w: 898, h: 299, d: 219, flaps: 1, glass: false, display: { x: 352, y: 116, w: 52, h: 22 } },
  aircon2: { w: 920, h: 285, d: 205, flaps: 2, glass: true, display: { x: 318, y: 128, w: 112, h: 44 } },
};

/** The body's outside in four smooth pieces: under it, the lip over the outlet, the front, the front edge of its top. */
export const BODY = {
  belly: [
    [0, 18],
    [30, 9],
    [72, 3],
  ],
  lip: [
    [178, 37],
    [190, 46],
    [207, 78],
  ],
  front: [
    [208, 81],
    [215, 140],
    [219, 205],
    [215, 258],
    [203, 284],
    [188, 296],
  ],
  top: [
    [186, 297],
    [174, 299],
  ],
} as const satisfies Record<string, readonly Side[]>;
/** The way of the air inside, from the drum fan down to the outlet: behind it, and before it. */
export const DUCT = {
  rear: [
    [66, 142],
    [50, 104],
    [50, 66],
    [62, 28],
    [78, 5],
  ],
  fore: [
    [156, 74],
    [162, 56],
    [178, 37],
  ],
} as const satisfies Record<string, readonly Side[]>;

/** The outlet's flap turns at its rear edge: how long it is, and its turn when it is shut (rad; more turns its front edge down). */
export const FLAP = { at: [78, 4], long: 104, shut: -0.32 } as const;
/** The drum fan: its middle (z, y), its radius, and its ends; its motor stands beyond the right one. */
export const DRUM = { z: 104, y: 92, r: 46, x0: -404, x1: 334 } as const;

/** The cold coil: three slabs, by the ends of the middle of their section. The inside view cuts it at `x1`, so that the fan behind it shows. */
export const COIL = {
  x0: -404,
  x1: 96,
  thick: 24,
  slabs: [
    [
      [168, 78],
      [172, 150],
    ],
    [
      [166, 158],
      [128, 256],
    ],
    [
      [114, 254],
      [56, 170],
    ],
  ],
} as const satisfies { x0: number; x1: number; thick: number; slabs: readonly (readonly [Side, Side])[] };
/** The filter lies before the coil; the view cuts it earlier. */
export const FILTER = {
  x0: -412,
  x1: -178,
  side: [
    [190, 82],
    [193, 152],
    [186, 168],
    [150, 262],
  ],
} as const satisfies { x0: number; x1: number; side: readonly Side[] };

/** The tubes of the coil, from its foot at the front round to its rear: ten, so that the way ends at the end where it began. */
export const TUBES: readonly Side[] = COIL.slabs.flatMap(([a, b], k) =>
  Array.from({ length: k === 1 ? 4 : 3 }, (_, i): Side => {
    const u = (i + 0.5) / (k === 1 ? 4 : 3);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  }),
);

/** The trunk to the corner of the room, and the pipes in it (their height and their distance from the wall). The corner is at `x0`. */
export const TRUNK = { x0: -854, y0: 40, y1: 122, d: 62, out: -806 } as const;
export const LINES = {
  gas: { y: 100, z: 33, r: 13 },
  liquid: { y: 73, z: 33, r: 10.5 },
  drain: { y: 54, z: 20, r: 8 },
} as const;

/** The part outside, behind the wall: its box, its fan, its coil, its compressor with the small tank before it, and its valve. */
export const OUTSIDE = {
  x: [-735, 45],
  y: [-860, -310],
  z: [-585, -300],
  fan: { x: -150, y: -585, r: 205, z: -470 },
  coil: { x0: -452, x1: -170, y0: -836, y1: -338, z: -330, thick: 30 },
  compressor: { x: -580, z: -440, r: 58, y0: -838, y1: -600 },
  tank: { x: -680, z: -430, r: 27, y0: -800, y1: -610 },
  valve: { x: -500, y: -410, z: -380 },
} as const;
/** The passes of the refrigerant through the outside coil, and how far the bends stand out of the coil outside and of the one inside. */
const PASSES = 8,
  WIDE_BEND = 24;
export const BEND = 15;

/** The pass `k` through a coil, from the middle of one bend to the middle of the next: every other one goes back. */
const pass = (k: number, [z, y]: Side, [x0, x1]: readonly [number, number]): P3[] =>
  (k % 2 === 0 ? [x0, x1] : [x1, x0]).map((x): P3 => [x, y, z]);

/** The way of the refrigerant, all round (mm), and which point of it each of the eight states of `cycle.ts` stands at. */
export function loopWay(): { pts: P3[]; marks: number[] } {
  const { compressor: c, tank, coil, valve: v } = OUTSIDE,
    pts: P3[] = [],
    marks: number[] = [];
  const go = (...more: P3[]): void => {
    pts.push(...more);
  };
  const mark = (): void => {
    marks.push(pts.length - 1);
  };
  go([c.x - c.r, c.y0 + 60, c.z]);
  mark(); // into the compressor
  go([c.x, c.y0 + 60, c.z], [c.x, c.y1 + 20, c.z]);
  mark(); // out of it, hot and at high pressure
  go([c.x, -520, c.z], [-520, -520, c.z], [-520, coil.y1 - 30, coil.z]);
  mark(); // into the outside coil
  for (let k = 0; k < PASSES; k++) {
    const y = coil.y1 - 30 - (k / (PASSES - 1)) * (coil.y1 - coil.y0 - 60);
    go(...pass(k, [coil.z, y], [coil.x0 - WIDE_BEND, coil.x1 + WIDE_BEND]));
    if (k === 1) {
      mark(); // it is a liquid from here on
    }
  }
  go([v.x, coil.y0 + 30, v.z], [v.x, v.y - 14, v.z]);
  mark(); // at the valve
  go([v.x, v.y + 14, v.z]);
  mark(); // behind the valve: cold and at low pressure
  const { gas, liquid } = LINES,
    { out } = TRUNK;
  go(
    [v.x, -250, v.z],
    [out - 14, -250, -160],
    [out - 14, liquid.y, -160],
    [out - 14, liquid.y, liquid.z],
    [-436, liquid.y, liquid.z],
    [-430, 60, 90],
  );
  for (const [k, tube] of TUBES.entries()) {
    go(...pass(k, tube, [COIL.x0 - BEND, COIL.x1 + BEND]));
    if (k === TUBES.length - 2) {
      mark(); // all of it is gas
    }
  }
  go([-430, 150, 50], [-436, gas.y, gas.z], [out + 14, gas.y, gas.z], [out + 14, gas.y, -120], [out + 14, -330, -120]);
  go([tank.x, -500, tank.z], [tank.x, tank.y0 + 20, tank.z], [c.x - c.r, c.y0 + 60, c.z]);
  mark(); // back at the compressor
  return { pts, marks };
}
