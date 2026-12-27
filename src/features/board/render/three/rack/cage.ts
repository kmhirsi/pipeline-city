// The cage behind a server's drive bays and its backplane (docs/render/rack.md "Inside a server"): sixteen bays, a socket for each drive. The sockets are the
// PC drive cable's plugs (`drive3d.ts`), a drive's own receptacle meets one.
import type { Group } from 'three';
import { perforatedFlatRun } from '../casekit3d';
import { block } from './kit';
import type * as kitTypes from './kit';
import { BAYS, DEPTHS, SERVER, mm } from './plan';
import { BAY_X } from './serverplan';

const CAGE = { x0: -SERVER.w / 2 + 3, x1: BAYS.x[1] + BAYS.n * BAYS.pitch + 2, top: SERVER.h - 4 } as const;
/** The backplane's face, which a drive's plug meets. */
export const BACKPLANE_Z = DEPTHS.cage + 1.6;

/** The cage and the backplane, in the server's frame. */
export function cage(g: Group, L: kitTypes.Looks): void {
  const { x0, x1, top } = CAGE,
    z = [DEPTHS.cage + 2, -1] as const;
  g.add(
    block({ x: [x0, x1], y: [top - 1, top], z }, L.steel),
    block({ x: [x0, x1], y: [SERVER.sheet, SERVER.sheet + 0.8], z }, L.steel),
    block({ x: [x0, x1], y: [3, top - 3], z: [DEPTHS.cage, BACKPLANE_Z] }, L.pcb),
  );
  // the walls between the bays, a rail in each bay's foot
  for (const x of [...BAYS.x, ...BAY_X.map((v) => v + BAYS.pitch / 2)]) {
    g.add(block({ x: [x - 0.35, x + 0.35], y: [2, top - 1], z }, L.steel));
  }
  for (const x of BAY_X) {
    g.add(
      block({ x: [x - 3.4, x + 3.4], y: [16, 50], z: [BACKPLANE_Z, BACKPLANE_Z + 3.4] }, L.plastic),
      block({ x: [x - 1.4, x + 1.4], y: [18, 48], z: [BACKPLANE_Z + 3.4, BACKPLANE_Z + 3.5] }, L.dark),
      // the holes the air goes through the backplane by
      block({ x: [x - 4.4, x + 4.4], y: [54, 78], z: [DEPTHS.cage - 0.1, BACKPLANE_Z + 0.1] }, L.dark),
      block({ x: [x - 4.4, x + 4.4], y: [6, 13], z: [DEPTHS.cage - 0.1, BACKPLANE_Z + 0.1] }, L.dark),
    );
  }
  const vents = perforatedFlatRun(
    mm(top),
    BAYS.x.map((x) => [mm(x + 4), mm(x + BAYS.n * BAYS.pitch - 4), mm(DEPTHS.cage + 12), mm(-10)]),
    'hex',
    mm(6),
    0x95_9a_a3,
    { metal: 0.6 },
  );
  g.add(...vents.children);
  // the plugs of the cables to the board
  for (let k = 0; k < 4; k++) {
    const x = x0 + 34 + k * 68;
    g.add(block({ x: [x - 12, x + 12], y: [44, 50], z: [DEPTHS.cage - 3.4, DEPTHS.cage] }, L.plastic, 0.6));
  }
}
