// The drives' own board in the deep server (docs/render/rack.md "The board"), on the floor beside the mainboard: the chip that shares the lanes among the sixteen
// drives under its block, its flash, its power, the row of sockets toward the backplane, the pack that keeps its memory alive. Built as the mainboard is.
import type { Group } from 'three';
import { mat } from '@/core/render/three/materials';
import { maskTop } from '../pcbmask3d';
import { pcbSlab } from '../pcbshape3d';
import type * as copperTypes from '../pcbcopper3d';
import { TOP_Z, at, boardBox, fins } from './boardkit';
import { boardParts } from './boardparts';
import type * as boardplanTypes from './boardplan';
import type { Looks } from './kit';
import { mm } from './plan';

/** The board, and the block on its chip (mm in the mainboard's frame: it lies east of it). */
const PLATE = { x0: 320, x1: 418, y0: 44, y1: 226 } as const,
  CHIP = { x: 362, y: 128, w: 44, d: 44 } as const,
  THICK = 37;
const each = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));

const PARTS: boardplanTypes.BoardPlan = {
  coils: each(4, (k) => [334 + k * 11, 62] as const),
  stages: each(4, (k) => [334 + k * 11, 71] as const),
  cans: [...each(5, (k) => [332 + k * 10, 52] as const), ...each(3, (k) => [398, 100 + k * 9] as const)],
  chips: [
    { x: 402, y: 150, w: 12, d: 10, h: 1.1, lines: ['DDR4', '1G'] },
    { x: 402, y: 166, w: 12, d: 10, h: 1.1, lines: ['DDR4', '1G'] },
    { x: 330, y: 100, w: 8, d: 6, h: 1.6, lines: ['FLASH'], legs: 5 },
    { x: 330, y: 114, w: 6, d: 5, h: 1.6, lines: ['HOT', 'SWAP'], legs: 4 },
  ],
  rows: [
    { x: 340, y: 102.4, n: 18, step: 2.4, pkg: '0603' },
    { x: 340, y: 154, n: 18, step: 2.4, pkg: '0402' },
    { x: 388, y: 108, n: 16, step: 2.4, along: true, pkg: '0402' },
    { x: 330, y: 206, n: 34, step: 2.4, pkg: '0402' },
  ],
  pins: [{ x: 402, y: 188, w: 14, d: 5.4, n: 5 }],
  drives: [],
  power: [{ x: 402, y: 56, w: 17, d: 10 }],
  ports: [],
  sticks: [],
  screws: [
    [325, 49],
    [413, 221],
    [325, 221],
    [413, 76],
  ],
  pads: each(24, (k) => ({
    x: 326 + ((k * 0.7549) % 1) * 64,
    y: 162 + ((k * 0.5698) % 1) * 40,
    w: 0.8,
    d: 0.8,
  })),
};
/** The sockets toward the backplane, one for each four drives. */
const SOCKETS = each(4, (k) => ({ x: 334 + k * 22, y: 217, w: 19, d: 8 }));

const run = (pts: readonly (readonly [number, number])[]): copperTypes.MaskCopper['traces'][number] => ({
  pts: pts.map(([x, y]) => [mm(x), mm(y)] as const),
  w: mm(0.3),
});

/** The lanes from the chip to each socket, side by side round one corner, and to its memory. */
function lanes(): copperTypes.MaskCopper {
  const down = SOCKETS.flatMap((s, k) =>
      each(8, (i) => {
        const x = 344 + (k * 8 + i) * 1.1,
          to = s.x - 4 + i * 1.1,
          y = 178 + (to < x ? k * 8 + i : 31 - k * 8 - i) * 0.7;
        return run([
          [x, 150],
          [x, y],
          [to, y + Math.abs(to - x) * 0.2],
          [to, 215],
        ]);
      }),
    ),
    memory = each(18, (i) =>
      run([
        [384, 142 + i * 1.1],
        [398, 146 + i * 1.3],
      ]),
    );
  return {
    traces: [...down, ...memory],
    vias: each(60, (k) => ({
      x: mm(324 + ((k * 0.7549) % 1) * 90),
      y: mm(48 + ((k * 0.5698) % 1) * 172),
      gnd: true,
    })),
    via: mm(0.32),
    drill: mm(0.15),
    ring: mm(0.32),
    hole: mm(0.15),
    pour: { clear: mm(0.25), edge: mm(1.2), round: mm(1) },
  };
}

/** The board on the floor, in board space. */
export function* expander(g: Group, L: Looks): Generator<void, void> {
  const { x0, x1, y0, y1 } = PLATE,
    r = { x: mm(x0), y: mm(y0), w: mm(x1 - x0), h: mm(y1 - y0) };
  g.add(
    pcbSlab(
      [
        [r.x, r.y],
        [r.x + r.w, r.y],
        [r.x + r.w, r.y + r.h],
        [r.x, r.y + r.h],
      ],
      { z0: TOP_Z - THICK, z1: TOP_Z },
      { mask: 0x0f_2a_1f },
    ),
    maskTop(
      'server-expander',
      { r, z: TOP_Z, px: 9 },
      {
        mask: '#0b2018',
        trace: '#1c4a38',
        seed: 3,
        copper: lanes,
        pads: PARTS.pads.map((p) => at(p.x, p.y, p)),
        pad: '#b8bcc4',
        parts: [
          { r: at(CHIP.x, CHIP.y, CHIP), ref: 'U1' },
          ...PARTS.chips.map((c, k) => ({ r: at(c.x, c.y, c), ref: `U${k + 2}` })),
          ...SOCKETS.map((s, k) => ({ r: at(s.x, s.y, s), ref: `BAY ${4 * k}-${4 * k + 3}` })),
        ],
        text: [{ x: mm(350), y: mm(90), s: 'AXB-16 EXPANDER', mm: 2.4 }],
      },
    ),
  );
  yield;
  yield* boardParts(g, PARTS, L);
  fins(g, { ...CHIP, h: 16, pitch: 3 }, L.satin);
  for (const s of SOCKETS) {
    g.add(
      boardBox(at(s.x, s.y, s), [0, mm(6.4)], { m: L.plastic, round: 0.4 }),
      boardBox(at(s.x, s.y, { w: s.w - 4, d: 2.2 }), [mm(6.4), mm(6.5)], { m: L.dark }),
    );
  }
  // (the pack in its wrap, with a strap over it)
  const wrap = mat(0x1f_3a_6b, { roughness: 0.45 });
  g.add(
    boardBox(at(402, 118, { w: 24, d: 44 }), [mm(0.4), mm(11)], { m: wrap, round: 3 }),
    boardBox(at(402, 118, { w: 25, d: 6 }), [mm(0.3), mm(11.6)], { m: L.plastic, round: 0.8 }),
  );
}
