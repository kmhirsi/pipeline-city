/* oxlint-disable import/max-dependencies -- a board built from the PC boards' own parts, each from its own file */
// The parts of a server's board (`boardplan.ts` says where each stands), all of them the PC boards' own: the coils and the chips (`pcbkit3d.ts`), the cans, the legs and
// the pins (`solids3d.ts`), the sockets (`sockets3d.ts`), the start drives (`nvme3d.ts`). In board space.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { mat } from '@/core/render/three/materials';
import type { Solid } from '../../boardParts';
import { screws } from '../casekit3d';
import { nvmeStickSteps } from '../nvme3d';
import { inductor, passiveRow, passives, pkg } from '../pcbkit3d';
import { epsSocket, sataPort } from '../sockets3d';
import { buildSolids } from '../solids3d';
import { TOP_Z, at, boardBox } from './boardkit';
import type * as boardplanTypes from './boardplan';
import { plainer } from './kit';
import type * as kitTypes from './kit';
import { mm } from './plan';

/** A leg's pitch, a pin's and its thickness, a can's radius (mm). */
const LEG = 1.27,
  PIN = { pitch: 2.54, thick: 0.64 },
  CAN = 2.7;

/** The legs along the two long sides of a chip. */
const legsOf = ({ x, y, d, w, legs = 0 }: boardplanTypes.BoardPlan['chips'][number]): Solid[] =>
  (['w', 'e'] as const).flatMap((side) =>
    Array.from({ length: legs }, (_, k): Solid => ({
      kind: 'leg',
      side,
      x: mm(x + (side === 'w' ? -w / 2 : w / 2)),
      y: mm(y + (k - (legs - 1) / 2) * Math.min(LEG, (d - 0.6) / Math.max(1, legs - 1))),
      w: 8,
      h: 8,
    })),
  );

/** The two rows of a pin header. */
const pinsOf = ({ x, y, n }: boardplanTypes.BoardPlan['pins'][number]): Solid[] =>
  Array.from({ length: 2 * n }, (_, i): Solid => ({
    kind: 'pin',
    x: mm(x + (Math.floor(i / 2) - (n - 1) / 2) * PIN.pitch),
    y: mm(y + ((i % 2) - 0.5) * PIN.pitch),
    s: mm(PIN.thick),
  }));

/** What stands on the board and is no socket of a part that comes off. */
export function* boardParts(board: Group, p: boardplanTypes.BoardPlan, L: kitTypes.Looks): Generator<void, void> {
  const g = new Group(),
    { coil = { w: 8, d: 8, h: 5.6, value: 'R15' } } = p;
  for (const [x, y] of p.coils) {
    inductor(g, at(x, y, coil), { z: TOP_Z, h: mm(coil.h), value: coil.value });
  }
  for (const [x, y] of p.stages) {
    pkg(g, at(x, y, { w: 5, d: 6 }), { z: TOP_Z, h: mm(0.9), lines: ['70A'] });
  }
  for (const { h, lines, ...c } of p.chips) {
    pkg(g, at(c.x, c.y, c), { z: TOP_Z, h: mm(h), lines });
  }
  yield;
  g.add(
    buildSolids(
      [
        ...p.cans.map(([x, y]): Solid => ({ kind: 'cap', x: mm(x), y: mm(y), r: mm(CAN) })),
        ...p.chips.flatMap((c) => legsOf(c)),
        ...p.pins.flatMap((h) => pinsOf(h)),
      ],
      false,
    ),
    screws(
      p.screws.map(([x, y]) => ({ x: mm(x), y: -mm(y), z: TOP_Z + 4 })),
      'z+',
      mm(3),
      L.bright,
    ),
  );
  for (const h of p.pins) {
    g.add(boardBox(at(h.x, h.y, h), [0, mm(2.5)], { m: L.plastic }));
  }
  passives(
    g,
    p.rows.flatMap(({ along = false, ...r }) =>
      passiveRow({ ...r, x: mm(r.x), y: mm(r.y), step: mm(r.step), turn: !along, alongY: along }),
    ),
    TOP_Z,
  );
  yield;
  yield* connectors(g, p, L);
  // (they are small and many: a chip's edge needs no round)
  board.add(plainer(g));
}

/** The sockets of the drives' cables with their steel cages, of the cards' power, the data ports, the start drives on their sockets. */
function* connectors(g: Group, p: boardplanTypes.BoardPlan, L: kitTypes.Looks): Generator<void, void> {
  for (const c of p.drives) {
    g.add(
      boardBox(at(c.x, c.y, c), [0, mm(6.4)], { m: L.plastic, round: 0.4 }),
      boardBox(at(c.x, c.y, { w: 2.2, d: c.d - 5 }), [mm(6.4), mm(6.5)], { m: L.dark }),
      ...[-1, 1].map((s) =>
        boardBox(at(c.x, c.y + (s * c.d) / 2, { w: c.w - 1, d: 1 }), [0, mm(7.4)], { m: L.bright }),
      ),
    );
  }
  for (const c of p.power) {
    g.add(epsSocket(at(c.x, c.y, c)));
  }
  for (const c of p.ports) {
    g.add(sataPort(at(c.x, c.y, c)));
  }
  yield;
  const holder: threeTypes.Material = mat(0x13_15_18, { roughness: 0.55 });
  for (const c of p.sticks) {
    yield* nvmeStickSteps(g, at(c.x, c.y, c), { name: 'Boot SSD', capacityBytes: 480e9, heatsink: false });
    g.add(boardBox(at(c.x - c.w / 2 - 5, c.y, { w: 6, d: c.d }), [0, mm(4)], { m: holder, round: 0.3 }));
  }
}
