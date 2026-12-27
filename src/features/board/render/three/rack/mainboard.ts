/* oxlint-disable import/max-dependencies -- a board built from the PC boards' own packages, each from its own file */
// A server's board, in board space (`boardkit.ts`): its mask, the regulators, the chipset, the controller that runs the server, the small parts, with the PC's own
// packages. The sockets, the memory and all that comes off are put on it by `inside.ts`.
import type { Group } from 'three';
import { drum } from '@/core/render/three/geometry';
import { maskTop } from '../pcbmask3d';
import { crystal, inductor, passiveRow, passives, pkg } from '../pcbkit3d';
import { pcbSlab } from '../pcbshape3d';
import { BLACK, keeper, laneSockets, phases } from './board2';
import { boardCopper } from './boardcopper';
import { TOP_Z, at, boardBox, fins } from './boardkit';
import type { Looks } from './kit';
import { dimmRect } from './memory';
import { BOARD, mm } from './plan';
import { CPUS, DIMMS, FAN_X, SINK, SOCKET, behind, riserSlots } from './serverplan';
import { secondBoard } from './tiers';

const PCB_T = 37;
/** The row of regulators before the processors, their fins (mm from the short board's rear edge). */
const VRM = { y: 219, sink: 230 } as const;

/** The regulators of a processor, on the cold side of it: a row of inductors, the switches under a low finned block. */
function regulators(g: Group, x: number, L: Looks): void {
  for (let k = 0; k < 6; k++) {
    inductor(g, at(x - 29 + k * 11.6, VRM.y, { w: 9, d: 9 }), { z: TOP_Z, h: mm(6), value: 'R15' });
  }
  fins(g, { x, y: VRM.sink, w: 72, d: 9, h: 13, pitch: 4 }, L.satin);
}

/** The controller that runs the server when the server itself is off, with its own memory, its flash and its clock; the network chip; near their jacks. `y0`: the board's rear edge. */
function control(g: Group, y0: number): void {
  pkg(g, at(66, y0 + 44, { w: 21, d: 21 }), { z: TOP_Z, h: mm(1.8), lines: ['BMC', '2600'] });
  pkg(g, at(88, y0 + 38, { w: 8, d: 12 }), { z: TOP_Z, h: mm(1.1), lines: ['DDR4', '512M'] });
  pkg(g, at(88, y0 + 54, { w: 8, d: 6 }), { z: TOP_Z, h: mm(1.4), lines: ['FLASH'] });
  pkg(g, at(24, y0 + 40, { w: 13, d: 13 }), { z: TOP_Z, h: mm(1.2), lines: ['10G PHY'] });
  crystal(g, at(42, y0 + 36, { w: 5, d: 3.2 }), { z: TOP_Z, h: mm(1), value: '25.000' });
}

/** A row of small parts. */
const near = (x: number, y: number, n: number): ReturnType<typeof passiveRow> =>
  passiveRow({ x: mm(x), y: mm(y), n, step: mm(2.4), pkg: '0603', turn: true });

/** The clock's cell, the riser's socket, the fans' plugs, small parts. */
function chips(g: Group, L: Looks, d: number): void {
  const [slot] = riserSlots({ d });
  const cell = at(292, 78, { w: 20, d: 20 });
  g.add(drum({ x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, z0: TOP_Z, z1: TOP_Z + mm(4), r: mm(10) }, L.bright));
  if (slot) {
    // (it runs along the air, under the riser's edge)
    const x = slot.x + 1 - BOARD.x,
      y = -behind({ d }) + 60;
    g.add(
      boardBox(at(x, y, { w: 7.4, d: 96 }), [0, mm(4.4)], { m: L.plastic }),
      boardBox(at(x, y, { w: 2.2, d: 92 }), [mm(4.4), mm(4.5)], { m: L.dark }),
    );
  }
  passives(
    g,
    [
      ...near(20, 78, 20),
      ...near(236, 70, 20),
      ...near(236, 12, 24),
      ...CPUS.flatMap((x) => passiveRow({ x: mm(x - 30), y: mm(90), n: 24, step: mm(2.6), pkg: '0805', turn: true })),
      ...CPUS.flatMap((x) => passiveRow({ x: mm(x - 30), y: mm(211), n: 24, step: mm(2.6), pkg: '0805', turn: true })),
    ],
    TOP_Z,
  );
  // the plugs of the fan wall's board along the front edge
  for (const x of FAN_X.slice(0, 4)) {
    const bx = x - BOARD.x;
    if (bx < BOARD.w - 8) {
      g.add(boardBox(at(bx, 240, { w: 14, d: 5 }), [0, mm(7)], { m: L.header }));
    }
  }
}

/** The parts that the two boards have each in its own way. */
function ownParts(g: Group, L: Looks, { y0, second }: { y0: number; second: boolean }): void {
  if (second) {
    for (const x of CPUS) {
      phases(g, L, { x, ...VRM });
    }
    laneSockets(g, L);
    keeper(g, y0);
    return;
  }
  for (const x of CPUS) {
    regulators(g, x, L);
  }
  // (the chipset under its block)
  fins(g, { x: 264, y: 40, w: 40, d: 40, h: 14, pitch: 3 }, L.satin);
  control(g, y0);
}

const GREEN = { slab: 0x17_3d_29, mask: '#143524', trace: '#1d4a33' } as const;

/** The board of a server `d` deep in board space, the short server's rear edge on the layout's y 0 and its west edge on x 0. `visual`: which board (`tiers.ts`). */
export function mainboard(g: Group, L: Looks, { d, visual }: { d: number; visual?: string | undefined }): void {
  const y0 = -behind({ d }),
    second = secondBoard(visual),
    tone = second ? BLACK : GREEN,
    r = { x: 0, y: mm(y0), w: mm(BOARD.w), h: mm(BOARD.d - y0) },
    corners = [
      [0, r.y],
      [r.w, r.y],
      [r.w, r.y + r.h],
      [0, r.y + r.h],
    ] as const;
  g.add(pcbSlab(corners, { z0: TOP_Z - PCB_T, z1: TOP_Z }, { mask: tone.slab }));
  g.add(
    maskTop(
      `server-${d}${second ? '-2' : ''}`,
      { r, z: TOP_Z, px: 8 },
      {
        mask: tone.mask,
        trace: tone.trace,
        seed: 7,
        copper: () => boardCopper(d),
        parts: [
          ...CPUS.map((x, k) => ({ r: at(x, SINK.y, { w: SOCKET.w + 6, d: SOCKET.d + 6 }), ref: `CPU${k + 1}` })),
          ...DIMMS.map((_, k) => ({ r: dimmRect(k), ref: `DIMM${k + 1}` })),
          { r: second ? at(265, 36, { w: 60, d: 42 }) : at(264, 40, { w: 42, d: 42 }), ref: second ? 'J1' : 'U1' },
          { r: at(66, y0 + 44, { w: 21, d: 21 }), ref: 'U2' },
          { r: at(24, y0 + 40, { w: 13, d: 13 }), ref: 'U3' },
        ],
      },
    ),
  );
  ownParts(g, L, { y0, second });
  chips(g, L, d);
}
