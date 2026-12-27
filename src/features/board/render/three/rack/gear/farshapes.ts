// The rack's gear as a few boxes in the rack's frame (docs/render/rack.md "The gear"), for its picture from afar (`farbody.ts`). Pure data, from the same measures as
// the models: a jack is a dark face where the model has its mouth.
import { EARS, HOLE, UNIT } from '../plan';
import { PANEL_JACK_Y, jackX } from '../patchpanel';
import { ARM, armLinks } from './arm';
import { BATTERY_INLET, BATTERY_OUTLETS } from './batteryshell';
import { BAY } from './batterytray';
import { FarBody } from './farbody';
import type * as bodyTypes from './farbody';
import { chassisOf, keyOf, seatOf, uprightAt } from './layout';
import type * as layoutTypes from './layout';
import { RINGS } from './plates';
import { FLAT, FLAT_OUTLET_Y, UPRIGHT, outletsAcross, outletsUp } from './sizes';
import { COPPER_PORTS, PORTS, portAt } from './switchface';

/** The looks' own colours (`kit.ts`), as the near models have them. */
const TONE = {
  front: 0x13_15_18,
  steel: 0x95_9a_a3,
  satin: 0x4e_53_60,
  dark: 0x05_06_08,
  cream: 0xd6_d1_c2,
  vent: 0x2a_2d_32,
  bright: 0xb9_ba_bf,
  touch: 0x1f_66_78,
  a: 0x2f_63_c8,
  b: 0xc2_3a_3a,
} as const;
const HALF = EARS.w / 2,
  BODY = 219;

type V3 = layoutTypes.V3;
type FarBox = bodyTypes.FarBox;
type Look = 'front' | 'rear';
type Size = readonly [number, number];
/** A dark mouth in a face that looks to the front or to the rear: across, up. */
const mouth = (
  [x, y, z]: V3,
  [w, h]: Size,
  { look = 'front', tone = TONE.dark }: { look?: Look; tone?: number } = {},
): FarBox => ({
  x: [x - w / 2, x + w / 2],
  y: [y - h / 2, y + h / 2],
  z: look === 'front' ? [z, z + 0.8] : [z - 0.8, z],
  tone,
  only: [look],
});
const REAR = { look: 'rear' } as const;
/** The same mark at both ends of a plate, `x` off its middle: its screws, its catches. */
const bothEnds = (x: number, [y, z]: Size, { size, tone }: { size: Size; tone: number }): FarBox[] =>
  [x, -x].map((v) => mouth([v, y, z], size, { tone }));
/** A device's body and the plate on its ears. */
const cased = (y: number, z: number, { h, d, tone }: { h: number; d: number; tone: number }): FarBox[] => [
  { x: [-BODY, BODY], y: [y, y + h], z: [z - d, z], tone },
  { x: [-HALF, HALF], y: [y, y + h], z: [z, z + EARS.t], tone: TONE.front },
  ...bothEnds(HOLE.x, [y + h / 2, z + 9], { size: [7.6, 7.6], tone: TONE.bright }),
];

function switchBoxes(y: number, z: number): FarBox[] {
  const ports = Array.from({ length: PORTS }, (_, p) => {
    const at = portAt(p);
    return mouth([at.x, y + at.y, z + at.z], p < COPPER_PORTS ? [11.4, 8] : [13.6, 8.6]);
  });
  return [
    ...cased(y, z, { h: UNIT - 0.8, d: 240, tone: TONE.steel }),
    ...ports,
    mouth([170, y + 22, z + EARS.t], [80, 30], { tone: TONE.vent }),
    mouth([-190, y + 32, z + EARS.t], [26, 5], { tone: TONE.cream }),
  ];
}

function panelBoxes(y: number, z: number): FarBox[] {
  return [
    { x: [-HALF, HALF], y: [y, y + UNIT - 0.8], z: [z, z + EARS.t], tone: TONE.front },
    { x: [jackX(0) - 8, jackX(23) + 8], y: [y + 7, y + 33], z: [z - 42, z], tone: TONE.cream },
    ...Array.from({ length: 24 }, (_, k) => mouth([jackX(k), y + PANEL_JACK_Y, z + EARS.t], [11.4, 8])),
  ];
}

function batteryBoxes(y: number, z: number): FarBox[] {
  const rear = z - 376,
    cover: FarBox = {
      x: [BAY.x[0] - 4, BAY.x[1] + 4],
      y: [y + 4, y + 84],
      z: [z + EARS.t, z + 14],
      tone: TONE.front,
      only: ['front', 'east', 'west', 'top'],
    };
  return [
    ...cased(y, z, { h: 2 * UNIT - 0.8, d: 376, tone: TONE.satin }),
    cover,
    mouth([BAY.x[0] + 7, y + 44, z + 14], [8, 24], { tone: TONE.touch }),
    mouth([BAY.x[1] - 7, y + 44, z + 14], [8, 24], { tone: TONE.touch }),
    mouth([180, y + 54, z + EARS.t], [20, 20], { tone: TONE.satin }),
    ...BATTERY_OUTLETS.map((o) => mouth([o.x, y + o.y, rear], [26, 20], REAR)),
    mouth([BATTERY_INLET.x, y + BATTERY_INLET.y, rear], [20, 26], REAR),
  ];
}

/** The bar: its plate, and each ring as its front. */
const barBoxes = (y: number, z: number): FarBox[] => [
  { x: [-HALF, HALF], y: [y, y + UNIT - 0.8], z: [z, z + EARS.t], tone: TONE.front },
  ...RINGS.flatMap((x): FarBox[] =>
    [4, 36].map((h) => ({ x: [x - 2.2, x + 2.2], y: [y + h, y + h + 4], z: [z, z + 50], tone: TONE.satin })),
  ),
];

const flatBoxes = (y: number): FarBox[] => [
  { x: [-BODY, BODY], y: [y, y + FLAT.h], z: [FLAT.z, FLAT.z + FLAT.d], tone: TONE.front },
  ...outletsAcross().map((x) => mouth([-x, y + FLAT_OUTLET_Y, FLAT.z], [26, 20], REAR)),
];

/** An upright strip, its colour on it: A's in the east (1), B's in the west (-1). */
function uprightBoxes({ y, len }: { y: number; len: number }, s: 1 | -1): FarBox[] {
  const x = s * UPRIGHT.x,
    w = UPRIGHT.w / 2,
    face = UPRIGHT.z;
  return [
    { x: [x - w, x + w], y: [y, y + len], z: [face, face + UPRIGHT.d], tone: TONE.front },
    mouth([x, y + len - 101, face], [30, 3], { look: 'rear', tone: s > 0 ? TONE.a : TONE.b }),
    ...outletsUp(len).map((v) => mouth([x, y + v, face], [26, 20], REAR)),
  ];
}

/** A server's arm, folded. */
function armBoxes(plan: layoutTypes.GearPlan, g: layoutTypes.GearItem): FarBox[] {
  const chassis = chassisOf(plan, g),
    { length } = armLinks(0, chassis),
    y = seatOf(g) + ARM.y,
    home = plan.rack.rail - chassis.d;
  const links = [ARM.inner, ARM.outer].map((z): FarBox => ({
    x: [ARM.x, ARM.x + length],
    y: [y - ARM.tall / 2, y + ARM.tall / 2],
    z: [home + z - 2, home + z + 2],
    tone: TONE.satin,
    only: ['front', 'rear', 'top'],
  }));
  // (the clips stand off the outer link, round the leads)
  const clips = [0.2, 0.5, 0.8].map((k) =>
    mouth([ARM.x + length * k, y, home + ARM.outer - 11.4], [14, ARM.tall + 4], REAR),
  );
  return [...links, ...clips];
}

/** Every device of the gear as boxes; a server's are its arm. */
function farBoxes(plan: layoutTypes.GearPlan, arms: boolean): { key: string; boxes: FarBox[] }[] {
  const { rail } = plan.rack,
    up = uprightAt(plan),
    shapes: Record<layoutTypes.GearKind, (y: number, g: layoutTypes.GearItem) => FarBox[]> = {
      switch: (y) => switchBoxes(y, rail),
      panel: (y) => panelBoxes(y, rail),
      battery: (y) => batteryBoxes(y, rail),
      bar: (y) => barBoxes(y, rail),
      strip: flatBoxes,
      blank: (y) => [
        { x: [-HALF, HALF], y: [y, y + UNIT - 0.8], z: [rail, rail + 3.6], tone: TONE.front },
        ...bothEnds(221, [y + 22, rail + 4], { size: [18, 11], tone: TONE.touch }),
      ],
      server: (_, g) => (arms ? armBoxes(plan, g) : []),
    };
  return [
    ...plan.gear.map((g) => ({ key: keyOf(g), boxes: shapes[g.kind](seatOf(g), g) })),
    { key: 'uprights', boxes: up ? [...uprightBoxes(up, 1), ...uprightBoxes(up, -1)] : [] },
  ];
}

/** The gear of this plan from afar, one mesh. */
export const farGear = (plan: layoutTypes.GearPlan, arms: boolean): FarBody => new FarBody(farBoxes(plan, arms));
