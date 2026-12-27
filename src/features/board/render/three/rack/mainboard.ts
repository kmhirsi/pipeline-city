/* oxlint-disable import/max-dependencies -- a board built from the PC boards' own packages, each from its own file */
// A server's board, in board space (`boardkit.ts`): its mask with the copper and the print, the finned blocks, the clock's cell, the sockets of the riser and of the fans;
// what else stands on it is in `boardplan.ts` and `boardparts.ts`. The sockets, the memory and all that comes off are put on it by `inside.ts`.
import { Group } from 'three';
import { drum } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { maskTop } from '../pcbmask3d';
import type * as maskTypes from '../pcbmask3d';
import { crystal } from '../pcbkit3d';
import { pcbSlab } from '../pcbshape3d';
import { BLACK, GREEN, LANES, laneSockets } from './board2';
import { boardCopper } from './boardcopper';
import { TOP_Z, at, boardBox, fins } from './boardkit';
import { boardParts } from './boardparts';
import { CHIPSET, SWITCH, VRM, boardPlan } from './boardplan';
import type * as boardplanTypes from './boardplan';
import { expander } from './expander';
import { settledSteps } from './kit';
import type * as kitTypes from './kit';
import { dimmRect } from './memory';
import { BOARD, mm } from './plan';
import { CPUS, DIMMS, FAN_X, SINK, SOCKET, behind, riserSlots } from './serverplan';
import { secondBoard } from './tiers';

const PCB_T = 37;
/** The mask is painted in parts of this length along the board (mm), at this many pixels a mm: a part is a step of the build. */
const PART = 114,
  PX = 9;

/** A board: how deep its server is, and which tier it is (`tiers.ts`). */
export interface WhichBoard {
  d: number;
  visual?: string | undefined;
}

/** The finned blocks over the regulators and the chipset; the second board has taller bright ones, and cable sockets in place of a chipset. */
function sinks(g: Group, L: kitTypes.Looks, second: boolean): void {
  for (const x of CPUS) {
    fins(
      g,
      { x, y: VRM.sink, ...(second ? { w: 74, d: 10, h: 17, pitch: 2.4 } : { w: 72, d: 9, h: 13, pitch: 4 }) },
      second ? L.bright : L.satin,
    );
  }
  if (second) {
    laneSockets(g, L);
  } else {
    fins(g, { ...CHIPSET, h: 14, pitch: 3 }, L.satin);
  }
}

/** The finned blocks, the clock's cell, the riser's socket, the plugs of the fans' board. */
function blocks(g: Group, L: kitTypes.Looks, { d, visual }: WhichBoard): void {
  const y0 = -behind({ d }),
    [slot] = riserSlots({ d });
  sinks(g, L, secondBoard(visual));
  if (y0 < 0) {
    fins(g, { ...SWITCH, h: 10, pitch: 2.6 }, L.satin);
  }
  // (off the bars that bring the current to the deep board)
  const cell = y0 < 0 ? at(112, 22, { w: 20, d: 20 }) : at(293, 13, { w: 20, d: 20 });
  g.add(drum({ x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, z0: TOP_Z, z1: TOP_Z + mm(4), r: mm(10) }, L.bright));
  crystal(g, at(42, y0 + 36, { w: 5, d: 3.2 }), { z: TOP_Z, h: mm(1), value: '25.000' });
  if (slot) {
    // (it runs along the air, under the riser's edge)
    const x = slot.x + 1 - BOARD.x,
      y = y0 + 60;
    g.add(
      boardBox(at(x, y, { w: 7.4, d: 96 }), [0, mm(4.4)], { m: L.plastic }),
      boardBox(at(x, y, { w: 2.2, d: 92 }), [mm(4.4), mm(4.5)], { m: L.dark }),
    );
  }
  for (const x of FAN_X.slice(0, 4)) {
    const bx = x - BOARD.x;
    if (bx < BOARD.w - 8) {
      g.add(boardBox(at(bx, 240, { w: 14, d: 5 }), [0, mm(7)], { m: L.header }));
    }
  }
}

/** Parts of one kind with their names in print. */
const named = (name: string, list: readonly boardplanTypes.Place[]): { r: geometryTypes.RectLike; ref: string }[] =>
  list.map((c, k) => ({ r: at(c.x, c.y, c), ref: `${name}${k + 1}` }));
/** Words in print, `size` mm high. */
const words = ([x, y]: boardplanTypes.Spot, s: string, size = 2): NonNullable<maskTypes.MaskArt['text']>[number] => ({
  x: mm(x),
  y: mm(y),
  s,
  mm: size,
});

/** What the board shows: its mask, its copper, the bare pads, and in print the place and the name of each part. */
function boardArt({ d, visual }: WhichBoard, p: boardplanTypes.BoardPlan): maskTypes.MaskArt {
  const y0 = -behind({ d }),
    copper = boardCopper(d),
    second = secondBoard(visual),
    { mask, trace } = second ? BLACK : GREEN;
  return {
    mask,
    trace,
    seed: 7,
    copper,
    pads: p.pads.map((q) => at(q.x, q.y, q)),
    pad: '#b8bcc4',
    parts: [
      ...CPUS.map((x, k) => ({ r: at(x, SINK.y, { w: SOCKET.w + 6, d: SOCKET.d + 6 }), ref: `CPU${k + 1}` })),
      ...DIMMS.map((_, k) => ({ r: dimmRect(k), ref: `${'ABCDEFGH'[k] ?? ''}1` })),
      ...named('U', p.chips),
      ...named(
        'L',
        p.coils.map(([x, y]) => ({ x, y, w: 8, d: 8 })),
      ),
      ...named('J', [...p.drives, ...p.power, ...p.pins]),
      ...named('M2_', p.sticks),
      second
        ? { r: at(LANES.x, LANES.y, LANES), ref: 'PCIE 1-4' }
        : { r: at(CHIPSET.x, CHIPSET.y, { w: 42, d: 42 }), ref: 'PCH' },
      ...(y0 < 0 ? [{ r: at(SWITCH.x, SWITCH.y, { w: 36, d: 36 }), ref: 'SW1' }] : []),
    ],
    text: [
      words([106, y0 + 6], second ? 'AXB-2S5  REV 2.0' : 'AXB-2S  REV 1.3', 3),
      words([106, y0 + 10], 'MADE FOR 2U CHASSIS'),
      words([136, 200], 'P1  P2'),
      words([20, 231], 'FRONT PANEL'),
    ],
  };
}

/** The board of a server `d` deep in board space, in steps: the short server's rear edge is on the layout's y 0 and its west edge on x 0. */
export function* mainboardSteps(g: Group, L: kitTypes.Looks, which: WhichBoard): Generator<void, void> {
  const { d } = which,
    second = secondBoard(which.visual),
    y0 = -behind({ d }),
    r = { x: 0, y: mm(y0), w: mm(BOARD.w), h: mm(BOARD.d - y0) },
    corners = [
      [0, r.y],
      [r.w, r.y],
      [r.w, r.y + r.h],
      [0, r.y + r.h],
    ] as const,
    plan = boardPlan({ d }, second),
    board = new Group(),
    art = boardArt(which, plan),
    n = Math.round((BOARD.d - y0) / PART);
  board.add(pcbSlab(corners, { z0: TOP_Z - PCB_T, z1: TOP_Z }, { mask: (second ? BLACK : GREEN).slab }));
  for (let k = 0; k < n; k++) {
    yield;
    const part = { ...r, y: r.y + (k * r.h) / n, h: r.h / n };
    board.add(maskTop(`server-${d}${second ? '-2' : ''}-${k}`, { r: part, whole: r, z: TOP_Z, px: PX }, art));
  }
  yield;
  yield* boardParts(board, plan, L);
  yield;
  blocks(board, L, which);
  g.add(board);
  yield;
  yield* settledSteps(board);
  if (y0 < 0) {
    const beside = new Group();
    yield;
    yield* expander(beside, L);
    g.add(beside);
    yield;
    yield* settledSteps(beside);
  }
}
