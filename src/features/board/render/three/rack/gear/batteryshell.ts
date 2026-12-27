// The battery supply's fixed face and its rear (docs/render/rack.md "The gear"): the display's frame, the buttons, the outlets, the inlet and its breaker.
import { Group } from 'three';
import { MAINS_V } from '@/features/site/sim/circuits';
import {
  EARS,
  FONT,
  SEG,
  block,
  decal,
  decalMat,
  drum,
  face,
  jackIn,
  jackLook,
  jackRow,
  mat,
  mm,
  perforated,
  screws,
  tex,
} from './parts';
import type * as partsTypes from './parts';
import type * as lampsTypes from './lamps';
import { inlet, outlet } from './mains';

/** The power button's middle on the face, and the lights' (mm). */
const BUTTON = { x: 180, y: 54 } as const,
  LIGHTS = [
    ['ON LINE', 60],
    ['BATTERY', 95],
    ['REPLACE', 130],
  ] as const,
  LIGHT_Y = 18;
/** The outlets' and the inlet's middles in the supply's frame (mm), their mouths to the rear. */
export const BATTERY_OUTLETS: readonly { x: number; y: number }[] = [-196, -162, -128, -94].flatMap((x) => [
  { x, y: 60 },
  { x, y: 30 },
]);
export const BATTERY_INLET = { x: 188, y: 24 } as const;

/** Its lights: on the line, on the battery, replace it, the button's ring, the rear's pilot light. */
export const batteryLamps = (): lampsTypes.LampSpot[] => [
  ...LIGHTS.map(([, x]) => ({ x: x - 6, y: LIGHT_Y, z: EARS.t + 0.2, w: 5, h: 2.4 })),
  { x: BUTTON.x, y: BUTTON.y - 14.5, z: EARS.t + 0.2, w: 12, h: 1.6 },
  { x: -60, y: 45, z: -376.4, w: 3, h: 3, back: true },
];

/** The fixed face beside the cover: the display's frame, the power button, two small keys, the words. */
export function batteryFace(L: partsTypes.Looks): Group {
  const g = new Group(),
    z = EARS.t,
    disc = { x: mm(BUTTON.x), y: -mm(BUTTON.y), sides: SEG.bigDisc };
  g.add(
    block({ x: [49, 147], y: [28, 76], z: [z, z + 1.2] }, L.plastic, 1),
    drum({ ...disc, z0: mm(z), z1: mm(z + 1.6), r: mm(12) }, L.satin),
    drum({ ...disc, z0: mm(z + 1.6), z1: mm(z + 3), r: mm(9.6) }, L.plastic),
  );
  for (const x of [170, 186]) {
    g.add(block({ x: [x - 5, x + 5], y: [14, 21], z: [z, z + 1.8] }, L.satin, 1));
  }
  perforated(g, face([26, 42], [10, 78]), { z: mm(z) + 1, kind: 'hex', pitch: mm(4.2), tone: 0x2a_2d_32, metal: 0.35 });
  const [x0, x1] = [48, 212],
    px = 6,
    map = tex('rack-battery-face', (x1 - x0) * px, 26 * px, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#d6d1c2';
      c.textBaseline = 'middle';
      c.font = `600 ${3 * px}px ${FONT}`;
      for (const [s, x] of LIGHTS) {
        c.fillText(s, (x - x0) * px, h - LIGHT_Y * px);
      }
      c.textAlign = 'center';
      c.fillText('TEST', (170 - x0) * px, h - 9 * px);
      c.fillText('MUTE', (186 - x0) * px, h - 9 * px);
    });
  g.add(decal(face([x0, x1], [0, 26]), mm(z) + 1, decalMat(map, { cut: true, rough: 0.6 })));
  return g;
}

/** The rear, built as seen from behind and turned: eight outlets in two banks, the two fans' grilles, the management jack, the inlet with its breaker. */
export function batteryRear(L: partsTypes.Looks, d: number): Group {
  const g = new Group(),
    row = jackRow(),
    h = 88.1,
    red = mat(0xc2_3a_3a, { roughness: 0.5 });
  g.rotation.y = Math.PI;
  g.position.z = -mm(d);
  g.add(block({ x: [-219, 219], y: [0, h], z: [-1.2, 0] }, L.satin));
  for (const { x, y } of BATTERY_OUTLETS) {
    outlet(g, { x: -x, y }, L);
  }
  for (const x of [-52, -94]) {
    perforated(g, face([x - 20, x + 20], [40, 80]), {
      z: 1,
      kind: 'hex',
      pitch: mm(4.4),
      tone: 0x4e_53_60,
      metal: 0.6,
    });
    const spots = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: mm(x + a * 17), y: mm(60 + b * 17), z: 6 })));
    g.add(screws(spots, 'z+', mm(2.2), L.bright));
  }
  inlet(g, { x: -BATTERY_INLET.x, y: BATTERY_INLET.y }, L);
  g.add(
    // (the breaker's button by the inlet)
    drum({ x: mm(-162), y: -mm(24), z0: 0, z1: mm(3), r: mm(6.4), sides: SEG.disc }, L.plastic),
    drum({ x: mm(-162), y: -mm(24), z0: mm(3), z1: mm(7), r: mm(4), sides: SEG.disc }, red),
  );
  jackIn(row, { x: mm(20), y: mm(24), face: mm(1.2) }, { look: jackLook(L.bright), fine: false });
  g.add(
    row,
    block({ x: [36, 50], y: [18, 30], z: [0, 1] }, L.bright, 0.6),
    block({ x: [38.5, 47.5], y: [20, 28], z: [1, 1.1] }, L.dark),
    rearPrint(),
  );
  return g;
}

/** The words at the rear: which outlets, the inlet, the breaker. */
function rearPrint() {
  const [x0, x1] = [-215, 215],
    px = 5,
    map = tex('rack-battery-rear', (x1 - x0) * px, 86 * px, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#e6e2d6';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `600 ${4 * px}px ${FONT}`;
      const say = (s: string, x: number, y: number): void => {
        c.fillText(s, (x - x0) * px, h - y * px);
      };
      say(`BATTERY BACKED OUTLETS   ${MAINS_V} V  10 A`, 145, 79);
      say('INPUT', -BATTERY_INLET.x, 40);
      say('BREAKER', -162, 38);
      say('MGMT', 20, 36);
      for (const [k, { x, y }] of BATTERY_OUTLETS.entries()) {
        if (k % 2 === 1) {
          say(String(k + 1), -x, y - 14);
        } else {
          say(String(k + 1), -x, y + 13);
        }
      }
    });
  return decal(face([x0, x1], [0, 86]), 2, decalMat(map, { cut: true, rough: 0.6 }));
}
