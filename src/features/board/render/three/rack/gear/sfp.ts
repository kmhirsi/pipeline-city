// The switch's fast ports: an SFP+ cage and the modules it takes (SFF-8432: a 13.4 x 8.5 mm body, 47.5 in the cage), an optical one with its duplex LC lead and
// the copper one with an RJ45 mouth. The PC's cages are QSFP+ (19 mm wide): a switch's 10 Gbit/s port is this smaller one.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { ADAPTER } from '../../plugspec3d';
import type { Plug } from './mains';
import { block, box, boxes, face, housingMat, insulatorMat, mat, mm, pvcMat, relief, softBox } from './parts';
import type * as partsTypes from './parts';

/** A cage's face, its mouth, how deep it is (mm). */
export const SFP = { w: 15, h: 10.2, mouth: { w: 13.8, h: 8.8 }, deep: 48 } as const;
/** How far a module stands out of the cage, and how far off the cage's face its cable leaves (mm). */
const OUT = { optic: 12, copper: 18, fibre: 46 } as const;
/** The radius of a duplex fibre lead and the colour of its jacket (aqua: OM3). */
export const FIBRE = { r: 1.6, tone: 0x3b_e3_ff } as const;

/** The cages with their middles at `at` in a face that looks along +z (its z in mm): the steel lip, the dark mouth, the spring fingers round it. */
export function cages(
  g: Group,
  at: readonly { x: number; y: number }[],
  { z, L }: { z: number; L: partsTypes.Looks },
): void {
  const fingers = [],
    M = SFP.mouth;
  for (const { x, y } of at) {
    g.add(
      block(
        { x: [x - SFP.w / 2, x + SFP.w / 2], y: [y - SFP.h / 2, y + SFP.h / 2], z: [z - SFP.deep, z + 0.8] },
        L.bright,
      ),
      block({ x: [x - M.w / 2, x + M.w / 2], y: [y - M.h / 2, y + M.h / 2], z: [z + 0.8, z + 0.9] }, L.dark),
    );
    for (let k = 0; k < 6; k++) {
      for (const s of [-1, 1]) {
        fingers.push({
          x: mm(x - 5.5 + k * 2.2),
          y: mm(y + s * (M.h / 2 + 0.1)),
          z: mm(z + 1),
          sx: mm(1.5),
          sy: mm(0.5),
          sz: mm(0.6),
        });
      }
    }
  }
  g.add(boxes(L.steel, fingers));
}

const zinc = (): threeTypes.Material => mat(0x95_9a_a3, { metalness: 0.85, roughness: 0.42 });

/** The module's body out of the cage by `out`, its bail latch swung down over its face in `tone`. */
function body(g: Group, out: number, tone: number): void {
  const m = housingMat(tone),
    y = -4.6;
  g.add(
    softBox(face([-6.7, 6.7], [-4.25, 4.25]), mm(-8), mm(out), zinc(), mm(0.4)),
    box({ x: [mm(-7.2), mm(-6.1)], y: [mm(y), mm(3)], z: [mm(out - 2.4), mm(out - 0.8)] }, m),
    box({ x: [mm(6.1), mm(7.2)], y: [mm(y), mm(3)], z: [mm(out - 2.4), mm(out - 0.8)] }, m),
    box({ x: [mm(-7.2), mm(7.2)], y: [mm(y - 1.2), mm(y)], z: [mm(out - 2.4), mm(out - 0.4)] }, m),
  );
}

/** The optical module with its duplex LC plug in it: the two small plugs in their clip, their boots, the two fibres that join in one lead. */
export function opticPlug(): Plug {
  const g = new Group(),
    shell = housingMat(0x1f_66_78),
    boot = pvcMat(0xd6_d1_c2),
    jacket = pvcMat(FIBRE.tone),
    z0 = OUT.optic;
  body(g, z0, 0x2f_63_c8);
  g.add(box({ x: [mm(-6), mm(6)], y: [mm(-3.4), mm(3.4)], z: [mm(z0), mm(z0 + 0.3)] }, insulatorMat()));
  for (const x of [-3.12, 3.12]) {
    const cone = relief(
      { z0: mm(z0 + 13), z1: mm(z0 + 27), r0: mm(2), r1: mm(1.2), pitch: mm(2.2), rib: mm(0.3) },
      boot,
    );
    cone.position.x = mm(x);
    g.add(
      box({ x: [mm(x - 2.3), mm(x + 2.3)], y: [mm(-2.3), mm(2.3)], z: [mm(z0), mm(z0 + 13)] }, shell),
      box({ x: [mm(x - 1), mm(x + 1)], y: [mm(2.3), mm(3.4)], z: [mm(z0 + 2), mm(z0 + 11)] }, shell),
      cone,
      box({ x: [mm(x - 0.8), mm(x + 0.8)], y: [mm(-0.8), mm(0.8)], z: [mm(z0 + 26), mm(OUT.fibre - 3)] }, jacket),
    );
  }
  g.add(
    box({ x: [mm(-5.6), mm(5.6)], y: [mm(-2.7), mm(-2)], z: [mm(z0 + 4), mm(z0 + 11)] }, shell),
    softBox(face([-4.4, 4.4], [-1.7, 1.7]), mm(OUT.fibre - 6), mm(OUT.fibre), jacket, mm(1.2)),
  );
  return { body: g, exit: { at: [0, 0, mm(OUT.fibre)], dir: [0, 0, 1] } };
}

/** The copper module (10GBASE-T): a longer body with an RJ45 mouth in its face. Its lead's plug goes in at `COPPER_FACE`. */
export function copperModule(): Group {
  const g = new Group(),
    { w, h } = ADAPTER.mouth;
  body(g, OUT.copper, 0x1d_1e_22);
  g.add(block({ x: [-w / 2, w / 2], y: [-h / 2, h / 2], z: [OUT.copper, OUT.copper + 0.1] }, insulatorMat()));
  return g;
}
/** The copper module's face off the cage's (mm). */
export const COPPER_FACE = OUT.copper;

/** The dust plug of an empty cage. */
export function dustPlug(): Group {
  const g = new Group(),
    m = housingMat();
  g.add(
    softBox(face([-6.9, 6.9], [-4.4, 4.4]), mm(-2), mm(1.4), m, mm(0.5)),
    box({ x: [mm(-3), mm(3)], y: [mm(-0.7), mm(0.7)], z: [mm(1.4), mm(4.4)] }, m),
  );
  return g;
}
