// The inside of the indoor unit, without its fan: the filter, the cold coil with its fins and its copper tubes, the trays for the water, the motor and the
// controller's box. Each is built from the coolers' own fins and copper.
import { DoubleSide, Group, Mesh, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { place, rounded, tube } from '@/core/render/three/geometry';
import { copper, finLadder } from '@/features/board/render/three/cooler/look';
import { tiled } from '@/features/board/render/three/casekit3d';
import { block, looks, mat, mm, rod, tex } from '@/features/board/render/three/rack/gear/parts';
import { BEND, COIL, DRUM, FILTER, LINES, TUBES } from './plan';
import type * as planTypes from './plan';
import { sheet } from './surface';

type P3 = planTypes.P3;
const units = (pts: readonly P3[]): [number, number, number][] => pts.map(([x, y, z]) => [mm(x), mm(y), mm(z)]);

/** A bent copper tube through these points (mm). */
export const bent = (pts: readonly P3[], { r, round }: { r: number; round: number }, m: threeTypes.Material): Mesh => {
  const line = rounded(units(pts), mm(round), 5);
  return tube(line, { r: mm(r), sides: 10, segs: line.length * 2 }, m);
};

/** The fins of a coil slab `w` by `h` (mm): one each `apart` mm along x. */
export function finFace([w, h]: readonly [number, number], tint: number, apart = 2.2): Mesh {
  const m = mat(tint, { map: tiled(finLadder('u'), Math.round(w / apart), 1), metalness: 0.35, roughness: 0.5 }),
    plane = new PlaneGeometry(mm(w), mm(h));
  return place(new Mesh(plane, m));
}

/** One slab of the coil between two points of the unit's side. */
function slabOf([a, b]: (typeof COIL.slabs)[number]): Group {
  const g = new Group(),
    [dz, dy] = [b[0] - a[0], b[1] - a[1]],
    long = Math.hypot(dz, dy),
    w = COIL.x1 - COIL.x0,
    t = COIL.thick / 2,
    core = mat(0x4e_53_60, { metalness: 0.5, roughness: 0.6 });
  g.position.set(mm((COIL.x0 + COIL.x1) / 2), mm(a[1]), mm(a[0]));
  g.rotation.x = Math.atan2(dz, dy);
  g.add(block({ x: [-w / 2, w / 2], y: [0, long], z: [-t + 0.6, t - 0.6] }, core));
  for (const side of [1, -1]) {
    const f = finFace([w, long], 0xd8_e4_f0);
    f.position.set(0, mm(long / 2), side * mm(t));
    f.rotation.y = side > 0 ? 0 : Math.PI;
    g.add(f);
  }
  // the end plates that hold the tubes
  const steel = looks().bright;
  for (const x of [-w / 2, w / 2]) {
    g.add(block({ x: [x - 1, x + 1], y: [-3, long + 3], z: [-t - 2, t + 2] }, steel));
  }
  return g;
}

/** The two pipes from the coil to the trunk. */
function feeds(): Mesh[] {
  const m = copper(),
    [first = [168, 90], last = [60, 180]] = [TUBES[0], TUBES.at(-1)],
    { gas, liquid } = LINES;
  return [
    bent(
      [
        [COIL.x0, first[1], first[0]],
        [-428, first[1], first[0]],
        [-430, 60, 90],
        [-436, liquid.y, liquid.z],
        [-470, liquid.y, liquid.z],
      ],
      { r: 4.6, round: 16 },
      m,
    ),
    bent(
      [
        [COIL.x0, last[1], last[0]],
        [-428, last[1], last[0]],
        [-430, 150, 50],
        [-436, gas.y, gas.z],
        [-470, gas.y, gas.z],
      ],
      { r: 6.4, round: 16 },
      m,
    ),
  ];
}

/** The bends that join the tubes at the coil's ends. */
function bends(): Group {
  const g = new Group(),
    m = copper(),
    way = { r: 4.2, round: 9 };
  for (const [k, [z, y]] of TUBES.entries()) {
    const next = TUBES[k + 1],
      [x, out] = k % 2 === 0 ? [COIL.x1, BEND] : [COIL.x0, -BEND];
    g.add(rod({ a: [mm(COIL.x0 - 4), mm(y), mm(z)], b: [mm(COIL.x0), mm(y), mm(z)], r: mm(4.2), sides: 10 }, m));
    if (next) {
      g.add(
        bent(
          [
            [x, y, z],
            [x + out, y, z],
            [x + out, next[1], next[0]],
            [x, next[1], next[0]],
          ],
          way,
          m,
        ),
      );
    }
  }
  return g;
}

/** The filter's net: fine threads over nothing. */
const net = (): threeTypes.Texture | null =>
  tex('air-filter', 64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#c9d6e4';
    c.lineWidth = 9;
    c.strokeRect(0, 0, w, h);
  });

function filter(): Group {
  const g = new Group(),
    { x0, x1, side } = FILTER,
    frame = mat(0xb9_ba_bf, { roughness: 0.5 }),
    m = mat(0xff_ff_ff, { map: tiled(net(), 74, 60), transparent: true, side: DoubleSide, roughness: 0.8 });
  g.add(sheet(side, [x0, x1], m));
  for (const x of [x0, (x0 + x1) / 2, x1]) {
    for (const [k, [z, y]] of side.entries()) {
      const next = side[k + 1];
      if (next) {
        g.add(rod({ a: [mm(x), mm(y), mm(z)], b: [mm(x), mm(next[1]), mm(next[0])], r: mm(2.4), sides: 8 }, frame));
      }
    }
  }
  for (const [z, y] of side) {
    g.add(rod({ a: [mm(x0), mm(y), mm(z)], b: [mm(x1), mm(y), mm(z)], r: mm(2.1), sides: 8 }, frame));
  }
  return g;
}

/** The trays under the coil: the water of the air drips off the cold fins. The front one stands before the outlet's upper edge. */
function trays(): Group {
  const g = new Group(),
    white = mat(0xb9_ba_bf, { roughness: 0.5 }),
    water = mat(0x3b_8f_c4, { roughness: 0.05, metalness: 0.1 }),
    x: [number, number] = [-414, 384];
  g.add(
    block({ x, y: [56, 59], z: [160, 203] }, white),
    block({ x, y: [59, 72], z: [200, 203] }, white),
    block({ x, y: [59, 68], z: [160, 163] }, white),
    block({ x: [x[0] + 2, x[1] - 2], y: [59, 61.5], z: [163, 200] }, water),
    block({ x, y: [152, 155], z: [34, 66] }, white),
    block({ x, y: [155, 166], z: [34, 37] }, white),
  );
  return g;
}

/** The motor of the drum fan, and the box of the controller with its board. */
function works(): Group {
  const g = new Group(),
    L = looks(),
    { y, z, x1 } = DRUM;
  g.add(
    rod({ a: [mm(x1 + 4), mm(y), mm(z)], b: [mm(x1 + 42), mm(y), mm(z)], r: mm(38), sides: 28 }, L.steel),
    rod({ a: [mm(x1), mm(y), mm(z)], b: [mm(x1 + 6), mm(y), mm(z)], r: mm(7), sides: 14 }, L.bright),
    rod({ a: [mm(DRUM.x0 - 14), mm(y), mm(z)], b: [mm(DRUM.x0), mm(y), mm(z)], r: mm(7), sides: 14 }, L.bright),
    block({ x: [388, 428], y: [44, 236], z: [18, 120] }, L.plastic, 2),
    block({ x: [391, 425], y: [50, 230], z: [120, 122] }, L.pcb),
    block({ x: [396, 412], y: [186, 214], z: [122, 146] }, mat(0x1f_66_78, { roughness: 0.5 }), 1),
    block({ x: [399, 415], y: [140, 156], z: [122, 125] }, L.dark, 0.5),
    block({ x: [396, 420], y: [60, 70], z: [122, 132] }, L.header, 0.6),
    block({ x: [396, 420], y: [78, 88], z: [122, 132] }, L.header, 0.6),
  );
  for (const at of [106, 122]) {
    g.add(rod({ a: [mm(402), mm(at), mm(122)], b: [mm(402), mm(at), mm(142)], r: mm(5.5), sides: 14 }, L.dark));
  }
  return g;
}

export interface Inside {
  /** Each child is one part. */
  root: Group;
  /** What gets cold. */
  coil: Group;
}

export function insideOf(): Inside {
  const root = new Group(),
    coil = new Group();
  root.name = 'aircon inside';
  coil.add(...COIL.slabs.map((s) => slabOf(s)), bends(), ...feeds());
  root.add(coil, works(), trays(), filter());
  return { root, coil };
}
