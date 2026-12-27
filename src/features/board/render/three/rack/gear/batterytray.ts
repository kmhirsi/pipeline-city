// The battery supply's front side (docs/render/rack.md "The gear"): its two hot-swap trays, and the cover that hides them. The game had only a coin cell: the
// sealed lead blocks, their sled and its handle are modelled here.
import { Group } from 'three';
import {
  SEG,
  badgeTex,
  block,
  boxes,
  decal,
  decalMat,
  drum,
  face,
  mat,
  mm,
  perforated,
  rod,
  settled,
  tex,
} from './parts';
import type * as partsTypes from './parts';

/** A tray: across, tall, deep; the two trays' middles; the bay they stand in (mm, the supply's frame). */
export const TRAY = { w: 107, h: 74, d: 316, y0: 6, x: [-157, -46] } as const;
export const BAY = { x: [-212, 9], y: [5, 82], z: [-324, 0] } as const;
/** A sealed lead block of 12 V and 9 Ah that lies on its side: 151 x 94 x 65. */
const CELL = { w: 94, h: 65, d: 151 } as const;

/** The label on a tray's face. */
const label = (k: number) =>
  tex(`rack-tray-${k}`, 420, 200, (c, w, h) => {
    c.fillStyle = '#d6d1c2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#16181d';
    c.font = '700 44px "Segoe UI", "DejaVu Sans", sans-serif';
    c.fillText(`BATTERY ${k === 0 ? 'A' : 'B'}`, 22, 62);
    c.font = '600 30px "Segoe UI", "DejaVu Sans", sans-serif';
    c.fillText('24 V   9 Ah   Pb', 22, 112);
    c.fillStyle = '#c23a3a';
    c.fillRect(22, 140, w - 44, 38);
    c.fillStyle = '#ffffff';
    c.font = '700 24px "Segoe UI", "DejaVu Sans", sans-serif';
    c.fillText('HOT SWAP: PULL', 34, 168);
  });

/** One tray in its own frame: its middle at x 0, its floor at y 0, its face at z 0. */
export function batteryTray(k: number, L: partsTypes.Looks): Group {
  const g = new Group(),
    half = TRAY.w / 2,
    cell = mat(0x2a_2d_32, { roughness: 0.55 }),
    lid = mat(0x4e_53_60, { roughness: 0.6 }),
    red = mat(0xc2_3a_3a, { roughness: 0.5 });
  g.name = 'battery tray';
  // the sled: its floor, two low sides, its face
  g.add(
    block({ x: [-half, half], y: [0, 1.2], z: [-TRAY.d, 0] }, L.steel),
    block({ x: [-half, -half + 1], y: [0, 30], z: [-TRAY.d, 0] }, L.steel),
    block({ x: [half - 1, half], y: [0, 30], z: [-TRAY.d, 0] }, L.steel),
    block({ x: [-half, half], y: [0, TRAY.h], z: [-1.4, 0] }, L.steel, 0.6),
  );
  for (const n of [0, 1]) {
    const z1 = -4 - n * (CELL.d + 3),
      z0 = z1 - CELL.d;
    g.add(
      block({ x: [-CELL.w / 2, CELL.w / 2], y: [1.4, CELL.h], z: [z0, z1 - 9] }, cell, 2),
      block({ x: [-CELL.w / 2 + 0.6, CELL.w / 2 - 0.6], y: [2, CELL.h - 0.6], z: [z1 - 8.6, z1] }, lid, 1.6),
      // (the two terminals with their boots, and the lead that joins the blocks)
      block({ x: [-36, -24], y: [CELL.h, CELL.h + 5], z: [z1 - 22, z1 - 10] }, red, 1),
      block({ x: [24, 36], y: [CELL.h, CELL.h + 5], z: [z1 - 22, z1 - 10] }, L.plastic, 1),
    );
  }
  g.add(
    rod({ a: [mm(30), mm(CELL.h + 3), mm(-24)], b: [mm(-30), mm(CELL.h + 3), mm(-168)], r: mm(2.4) }, L.plastic),
    rod({ a: [mm(-30), mm(CELL.h + 3), mm(-24)], b: [mm(-30), mm(CELL.h + 3), mm(-170)], r: mm(2.4) }, red),
    // the connector at the rear that meets the supply's
    block({ x: [-19, 19], y: [18, 40], z: [-TRAY.d - 8, -TRAY.d + 6] }, L.plastic, 1.5),
  );
  const print = decalMat(label(k), { rough: 0.6 });
  g.add(decal(face([-49, -7], [44, 64]), 1, print));
  handle(g, L);
  return settled(g);
}

/** The bar that a hand pulls, on two ears, and the latch beside it. */
function handle(g: Group, L: partsTypes.Looks): void {
  const y = 24;
  for (const x of [-34, 20]) {
    g.add(block({ x: [x - 3, x + 3], y: [y - 5, y + 5], z: [0, 13] }, L.satin, 1));
  }
  g.add(
    rod({ a: [mm(-34), mm(y), mm(11)], b: [mm(20), mm(y), mm(11)], r: mm(3.6), sides: SEG.part }, L.plastic),
    block({ x: [32, 47], y: [12, 36], z: [0, 4] }, L.touch, 1.2),
    drum({ x: mm(39.5), y: -mm(56), z0: 0, z1: mm(5), r: mm(5), sides: SEG.disc }, L.bright),
  );
}

/** The cover over the trays, its back on the ears' plate at z 0: a thin shell with vents, the maker's mark and a catch at each end. */
export function batteryCover(L: partsTypes.Looks): Group {
  const g = new Group(),
    [x0, x1] = [-217, 14],
    [y0, y1] = [2.5, 85.5],
    deep = 25;
  g.name = 'battery cover';
  g.add(
    block({ x: [x0, x1], y: [y0, y1], z: [deep - 3, deep] }, L.front, 1.4),
    block({ x: [x0, x0 + 2], y: [y0, y1], z: [0.4, deep - 1] }, L.front),
    block({ x: [x1 - 2, x1], y: [y0, y1], z: [0.4, deep - 1] }, L.front),
    block({ x: [x0, x1], y: [y0, y0 + 2], z: [0.4, deep - 1] }, L.front),
    block({ x: [x0, x1], y: [y1 - 2, y1], z: [0.4, deep - 1] }, L.front),
  );
  for (const y of [
    [11, 29],
    [59, 77],
  ] as const) {
    perforated(g, face([x0 + 22, x1 - 22], y), {
      z: mm(deep) + 1,
      kind: 'slot',
      pitch: mm(6),
      tone: 0x2a_2d_32,
      metal: 0.35,
    });
  }
  const badge = badgeTex('rack-battery', 768, 160, 'raiden', '#d6d9de', null, '#131518', { h: 0.72 });
  g.add(decal(face([-150, -54], [34, 54]), mm(deep) + 1, decalMat(badge, { metal: 0.3, rough: 0.5 })));
  g.add(
    boxes(
      L.touch,
      [x0 + 11, x1 - 11].map((x) => ({ x: mm(x), y: mm(44), z: mm(deep + 0.4), sx: mm(9), sy: mm(24), sz: mm(2.4) })),
    ),
  );
  return settled(g);
}
