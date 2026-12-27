// What the switch's lid covers (docs/render/rack.md "The gear"): behind the jacks their transformers, then the port chips, the switch chip under its finned block,
// the small processor with its memory (the router's own packages), and at the east side its supply on a board of its own. Two 40 mm fans blow out of the rear.
import { Group } from 'three';
import { can, choke, sinkPlate, transformer } from './powerparts';
import { columnX } from './switchface';
import {
  at,
  block,
  boxes,
  crystal,
  fanPart,
  inductor,
  legs,
  maskTop,
  mat,
  mm,
  passiveRow,
  passives,
  pcbSlab,
  pkg,
  qfnLeads,
  softBox,
} from './parts';
import type * as partsTypes from './parts';

/** The board in the switch: its west edge, its rear edge, its size, its top over the switch's floor (mm). */
export const DECK = { x: -212, z: -206, w: 331, d: 200, top: 7 } as const;
const T = 1.6,
  /** The chips on the board (mm from its west and its rear edge). */
  CHIP = { x: 182, y: 84, size: 35 },
  CPU = { x: 262, y: 104, size: 15 },
  PSU = { x: 122, z: -226, w: 88, d: 140 } as const,
  FANS_X = [-150, -106] as const;
/** The port chips' middles, each behind its eight ports, and the row of transformers behind the jacks (mm on the board). */
const phyX = [0, 1, 2].map((k) => (columnX(k * 4) + columnX(k * 4 + 3)) / 2 - DECK.x),
  PHY_Y = 131,
  MAG_Y = 160;

/** A point on the board in the switch's frame (mm). */
export const onDeck = (x: number, y: number, up = 0): { x: number; y: number; z: number } => ({
  x: DECK.x + x,
  y: DECK.top + up,
  z: DECK.z + y,
});
/** Where a frame passes: a port's transformer and the port chip that serves it (its place on the board, mm), and the switch chip. */
export const STAGES = {
  magnetics: (c: number) => ({ x: columnX(c) - DECK.x, y: MAG_Y }),
  phy: (c: number) => ({ x: phyX[Math.floor(c / 4)] ?? 0, y: PHY_Y }),
  chip: CHIP,
} as const;

/** The chips, the transformers and the small parts, in board space. */
function chips(g: Group): void {
  const tin = mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.32 });
  for (let c = 0; c < 12; c++) {
    const s = STAGES.magnetics(c),
      r = at(s.x, s.y, { w: 11.6, d: 15 });
    pkg(g, r, { z: 0, h: mm(5.8), lines: c % 2 === 0 ? ['2x1G', '1:1CT'] : [], dot: true });
    legs(g, r, { n: 6, pitch: mm(1.9), tin });
  }
  for (const [k, x] of phyX.entries()) {
    const r = at(x, PHY_Y, { w: 19, d: 19 });
    pkg(g, r, { z: 0, h: mm(1.4), lines: ['RL-P8', `PHY ${k}`] });
    qfnLeads(g, r, { pitch: mm(0.6), tin });
    crystal(g, at(x + 15, PHY_Y + 4, { w: 3.2, d: 2.5 }), { z: 0, h: mm(0.8), value: '25.000' });
  }
  pkg(g, at(CHIP.x, CHIP.y, { w: CHIP.size, d: CHIP.size }), { z: 0, h: mm(2.2), lines: [], lid: true });
  const cpu = at(CPU.x, CPU.y, { w: CPU.size, d: CPU.size }),
    flash = at(CPU.x + 26, CPU.y - 26, { w: 12, d: 18 });
  pkg(g, cpu, { z: 0, h: mm(1.4), lines: ['RL-C2', '2C 800MHz'] });
  pkg(g, at(CPU.x, CPU.y - 26, { w: 9, d: 13 }), { z: 0, h: mm(1.1), lines: ['512MB', 'DDR3L'] });
  pkg(g, flash, { z: 0, h: mm(1.1), lines: ['NAND', '256MB'] });
  legs(g, flash, { n: 18, pitch: mm(0.9), tin });
  crystal(g, at(CPU.x + 16, CPU.y + 5, { w: 3.2, d: 5 }), { z: 0, h: mm(0.9), value: '25.000' });
}

/** The board's own regulators by the supply's plug, and the small parts round the chips. */
function regulators(g: Group, L: partsTypes.Looks): void {
  for (let k = 0; k < 4; k++) {
    inductor(g, at(226 + k * 14, 34, { w: 10, d: 10 }), { z: 0, h: mm(5), value: k > 1 ? 'R22' : 'R47' });
    can(g, { x: 226 + k * 14, y: 19 }, { r: 3.2, h: 9 });
  }
  passives(
    g,
    [
      ...passiveRow({ x: mm(20), y: mm(146), n: 74, step: mm(2.5), pkg: '0402', turn: true }),
      ...passiveRow({ x: mm(148), y: mm(58), n: 24, step: mm(2.8), pkg: '0402', turn: true }),
      ...passiveRow({ x: mm(148), y: mm(110), n: 24, step: mm(2.8), pkg: '0402', turn: true }),
      ...passiveRow({ x: mm(250), y: mm(92), n: 10, step: mm(2.4), pkg: '0402', turn: true }),
      ...passiveRow({ x: mm(222), y: mm(46), n: 22, step: mm(2.6), pkg: '0603', turn: true }),
      ...passiveRow({ x: mm(28), y: mm(24), n: 40, step: mm(2.8), pkg: '0603', turn: true }),
    ],
    0,
  );
  // (the plug that the supply's leads end in)
  g.add(softBox(at(316, 34, { w: 12, d: 26 }), 0, mm(9), L.header, mm(0.6)));
}

/** The finned block on the switch chip, its fins along the air, its two spring pins. */
export function chipSink(L: partsTypes.Looks): Group {
  const g = new Group(),
    W = 64,
    n = 17;
  g.name = 'switch heatsink';
  g.add(
    softBox(at(CHIP.x, CHIP.y, { w: W, d: 58 }), mm(2.3), mm(6), L.satin, mm(0.5)),
    boxes(
      L.satin,
      Array.from({ length: n }, (_, k) => ({
        x: mm(CHIP.x - W / 2 + 0.8 + (k * (W - 1.6)) / (n - 1)),
        y: -mm(CHIP.y),
        z: mm(14),
        sx: mm(1.1),
        sy: mm(58),
        sz: mm(16.5),
      })),
    ),
  );
  return g;
}

/** The supply on its own board: the mains side by the inlet, the transformer in the middle, the 12 V side toward the front, an insulating wall between it and the switch's board. */
function supply(g: Group, L: partsTypes.Looks): void {
  const S = new Group(),
    { w, d } = PSU,
    corners = [
      [0, 0],
      [mm(w), 0],
      [mm(w), mm(d)],
      [0, mm(d)],
    ] as const;
  S.rotation.x = -Math.PI / 2;
  S.position.set(mm(PSU.x), mm(DECK.top), mm(PSU.z));
  S.add(pcbSlab(corners, { z0: -mm(T), z1: 0 }, { mask: 0x7a_5a_33 }));
  choke(S, { x: 26, y: 24 }, 10);
  S.add(softBox(at(50, 20, { w: 18, d: 9 }), 0, mm(15), mat(0xd4_af_5f, { roughness: 0.5 }), mm(0.8)));
  can(S, { x: 26, y: 54 }, { r: 11, h: 27 });
  sinkPlate(S, { x: 60, y: 48 }, { w: 40, h: 26, n: 2 });
  transformer(S, { x: 42, y: 86 }, { w: 34, d: 30, h: 26 });
  sinkPlate(S, { x: 28, y: 112 }, { w: 34, h: 24, n: 2 });
  for (const x of [56, 68, 80]) {
    can(S, { x, y: 112 }, { r: 5, h: 18 });
  }
  choke(S, { x: 66, y: 127 }, 8);
  const wires = [0, 1, 2, 3].map((k) => ({
    x: mm(-4),
    y: -mm(66 + k * 3.2),
    z: mm(6 - k * 0.2),
    sx: mm(20),
    sy: mm(1.9),
    sz: mm(1.9),
  }));
  S.add(boxes(mat(0x13_15_18, { roughness: 0.55 }), wires.slice(0, 2)), boxes(mat(0xc8_40_2f, {}), wires.slice(2)));
  // (the inlet's body and its two leads to the board)
  g.add(
    block({ x: [163, 189], y: [13, 31], z: [-239, -227] }, L.plastic, 1),
    block({ x: [169, 171], y: [24, 26], z: [-228, -212] }, mat(0x7a_4a_2c, {}), 0.6),
    block({ x: [181, 183], y: [24, 26], z: [-228, -212] }, mat(0x2f_63_c8, {}), 0.6),
  );
  g.add(
    S,
    block({ x: [PSU.x - 2.4, PSU.x - 1.6], y: [3, 38], z: [PSU.z + 2, -92] }, mat(0xd6_d1_c2, { roughness: 0.5 })),
  );
}

/** The board's face: the teal of the network cards, its copper between the chips. */
const mask = (r: { x: number; y: number; w: number; h: number }) =>
  maskTop(
    'rack-switch',
    { r, z: 0, px: 8 },
    {
      mask: '#0f3a49',
      trace: '#185067',
      seed: 11,
      parts: [
        { r: at(CHIP.x, CHIP.y, { w: CHIP.size, d: CHIP.size }), ref: 'U1' },
        ...phyX.map((x, k) => ({ r: at(x, PHY_Y, { w: 20, d: 20 }), ref: `U${k + 2}` })),
        ...Array.from({ length: 12 }, (_, c) => ({
          r: at(STAGES.magnetics(c).x, MAG_Y, { w: 12, d: 16 }),
          ref: `T${c + 1}`,
        })),
        { r: at(CPU.x, CPU.y, { w: 16, d: 16 }), ref: 'U5' },
        { r: at(CPU.x, CPU.y - 26, { w: 10, d: 14 }), ref: 'U6' },
        { r: at(CPU.x + 26, CPU.y - 26, { w: 13, d: 19 }), ref: 'U7' },
      ],
    },
  );

/** The inside in the switch's frame, the rotors that turn, and the block over the chip (the overlay takes it away). */
export function switchInside(L: partsTypes.Looks, rear: number): { root: Group; rotors: Group[]; sink: Group } {
  const g = new Group(),
    flat = new Group(),
    lift = new Group(),
    r = { x: 0, y: 0, w: mm(DECK.w), h: mm(DECK.d) },
    corners = [
      [0, 0],
      [r.w, 0],
      [r.w, r.h],
      [0, r.h],
    ] as const;
  g.name = 'switch inside';
  for (const f of [flat, lift]) {
    f.rotation.x = -Math.PI / 2;
    f.position.set(mm(DECK.x), mm(DECK.top), mm(DECK.z));
  }
  flat.add(pcbSlab(corners, { z0: -mm(T), z1: 0 }, { mask: 0x0f_3a_49 }), mask(r));
  chips(flat);
  regulators(flat, L);
  supply(g, L);
  const sink = chipSink(L);
  lift.add(sink);
  g.add(flat, block({ x: [columnX(0) - 9, columnX(11) + 9], y: [DECK.top, 35], z: [-24, -1] }, L.bright));
  const rotors = FANS_X.map((x) => {
    const { root, spin } = fanPart({ size: 40, tier: 0 }, mm(38), { depth: mm(20), level: 1 }),
      turning = new Group();
    root.position.set(mm(x), mm(21.6), mm(rear + 13));
    turning.position.copy(root.position);
    turning.userData['spin'] = true;
    turning.add(spin.rotor);
    g.add(root, turning);
    return turning;
  });
  return { root: g, rotors, sink: lift };
}
