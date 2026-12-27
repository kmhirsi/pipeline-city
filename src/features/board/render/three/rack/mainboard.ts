// A server's board, in board space (`boardkit.ts`): its mask, its two CPUs, their regulators, the chipset and the small parts, with the PC's own packages.
import { Group } from 'three';
import { drum } from '@/core/render/three/geometry';
import { maskTop } from '../pcbmask3d';
import { inductor, passiveRow, passives, pkg } from '../pcbkit3d';
import { pcbSlab } from '../pcbshape3d';
import { CPUS, SINK, TOP_Z, at, boardBox, fins } from './boardkit';
import { cpu } from './cpu';
import type { Looks } from './kit';
import { BOARD, FANS, mm } from './plan';

const PCB_T = 37;

/** The regulators behind each CPU: a row of inductors under a low finned block. */
function regulators(g: Group, x: number, L: Looks): void {
  for (let k = 0; k < 6; k++) {
    inductor(g, at(x - 32 + k * 12.8, 84, { w: 9, d: 9 }), { z: TOP_Z, h: mm(6), value: 'R15' });
  }
  fins(g, { x, y: 70, w: 72, d: 13, h: 17, pitch: 4 }, L.satin);
}

/** The rear of the board: the chipset under its block, the controller that runs the server, a slot for each bracket, the clock's cell, small parts. */
function chips(g: Group, L: Looks): void {
  fins(g, { x: 150, y: 38, w: 42, d: 42, h: 14, pitch: 3 }, L.satin);
  pkg(g, at(96, 44, { w: 21, d: 21 }), { z: TOP_Z, h: mm(1.8), lines: ['BMC', '2600'] });
  pkg(g, at(64, 40, { w: 12, d: 10 }), { z: TOP_Z, h: mm(1.2), lines: ['10G PHY'] });
  for (const x of [246, 270]) {
    g.add(
      boardBox(at(x, 60, { w: 7.4, d: 84 }), [0, mm(11)], L.plastic),
      boardBox(at(x, 60, { w: 2, d: 80 }), [mm(11), mm(11.1)], L.dark),
    );
  }
  const cell = at(196, 40, { w: 20, d: 20 });
  g.add(drum({ x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, z0: TOP_Z, z1: TOP_Z + mm(4), r: mm(10) }, L.bright));
  passives(
    g,
    [
      ...passiveRow({ x: mm(84), y: mm(58), n: 12, step: mm(2.2), pkg: '0603', turn: true }),
      ...passiveRow({ x: mm(126), y: mm(64), n: 20, step: mm(2.4), pkg: '0603', turn: true }),
      ...passiveRow({ x: mm(20), y: mm(214), n: 40, step: mm(2.6), pkg: '0805', turn: true }),
      ...passiveRow({ x: mm(176), y: mm(214), n: 40, step: mm(2.6), pkg: '0805', turn: true }),
    ],
    TOP_Z,
  );
  // the fans' headers along the front edge
  for (let k = 0; k < FANS.n; k++) {
    g.add(boardBox(at(30 + k * 61, 234, { w: 13, d: 6 }), [0, mm(8)], L.header));
  }
}

/** The board in board space, its rear edge on the layout's y 0 and its west edge on x 0. */
export function mainboard(L: Looks): Group {
  const g = new Group(),
    r = { x: 0, y: 0, w: mm(BOARD.w), h: mm(BOARD.d) },
    corners = [
      [0, 0],
      [r.w, 0],
      [r.w, r.h],
      [0, r.h],
    ] as const;
  g.add(pcbSlab(corners, { z0: TOP_Z - PCB_T, z1: TOP_Z }, { mask: 0x17_3d_29 }));
  g.add(
    maskTop(
      'server',
      { r, z: TOP_Z, px: 8 },
      {
        mask: '#143524',
        trace: '#1d4a33',
        seed: 7,
        parts: [
          ...CPUS.map((x, k) => ({ r: at(x, SINK.y, { w: SINK.w, d: SINK.d }), ref: `CPU${k + 1}` })),
          { r: at(150, 38, { w: 44, d: 44 }), ref: 'U1' },
          { r: at(96, 44, { w: 21, d: 21 }), ref: 'U2' },
          { r: at(64, 40, { w: 12, d: 10 }), ref: 'U3' },
          ...[246, 270].map((x, k) => ({ r: at(x, 60, { w: 7.4, d: 84 }), ref: `SLOT${k + 1}` })),
        ],
      },
    ),
  );
  for (const x of CPUS) {
    cpu(g, x, L);
    regulators(g, x, L);
  }
  chips(g, L);
  return g;
}
