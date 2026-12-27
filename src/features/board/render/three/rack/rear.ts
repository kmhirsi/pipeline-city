// A server's rear (docs/render/rack.md): the two supplies one on the other, the board's jacks, two slots with their blank brackets, the vents over them.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { screws, perforated } from '../casekit3d';
import { jackLook } from '../rj45jack3d';
import { jackIn, jackRow } from '../routerjacks3d';
import { block, face } from './kit';
import type * as kitTypes from './kit';
import { SERVER, SUPPLY, mm } from './plan';
import { supply } from './supply';

/** The board's jacks from the middle out (the rear's own frame, x as seen from behind), the USB pair, the display's plug. */
const JACKS = [-52, -36, -14] as const,
  PORT_Y = 13.8;

/** The ports over the board's rear edge. */
function ports(g: Group, L: kitTypes.Looks): void {
  const row = jackRow(),
    look = jackLook(L.bright);
  for (const x of JACKS) {
    jackIn(row, { x: mm(x), y: mm(PORT_Y), face: mm(1.2) }, { look, fine: false });
  }
  g.add(row);
  for (const y of [9, 17]) {
    g.add(
      block({ x: [4, 18], y: [y, y + 6.4], z: [0, 1] }, L.bright),
      block({ x: [4.7, 17.3], y: [y + 0.7, y + 5.7], z: [1, 1.1] }, L.dark),
      block({ x: [5.4, 16.6], y: [y + 1.1, y + 3], z: [1.1, 1.4] }, L.touch),
    );
  }
  g.add(
    block({ x: [30, 61], y: [9, 21], z: [0, 1] }, L.bright, 0.8),
    block({ x: [36, 55], y: [10.6, 19.4], z: [1, 5.5] }, L.bright, 1.5),
    block({ x: [37.4, 53.6], y: [11.8, 18.2], z: [5.5, 5.6] }, L.dark),
  );
}

/** The slots' two blank brackets, a screw over each. */
function brackets(g: Group, L: kitTypes.Looks): void {
  const xs = [-132, -111];
  for (const x of xs) {
    g.add(block({ x: [x, x + 18.4], y: [5, 81], z: [0, 1.2] }, L.bright, 0.6));
    perforated(g, face([x + 4, x + 14.4], [16, 68]), { z: mm(1.2) + 1, kind: 'slot', pitch: mm(5), tone: 0x95_9a_a3 });
  }
  const spots = xs.map((x) => ({ x: mm(x + 9.2), y: mm(76), z: mm(1.2) }));
  g.add(screws(spots, 'z+', mm(2.8), L.satin));
}

/** The rear in the server's frame. `light`: the supplies' status light. */
export function serverRear(L: kitTypes.Looks, light: threeTypes.Material): Group {
  const g = new Group(),
    half = SERVER.w / 2,
    { h, d, sheet } = SERVER;
  g.name = 'server rear';
  // (built as seen from behind, then turned to face away: its x is the server's, mirrored)
  g.rotation.y = Math.PI;
  g.position.z = -mm(d);
  g.add(block({ x: [-half, half], y: [0, h], z: [-sheet, 0] }, L.steel));
  ports(g, L);
  brackets(g, L);
  perforated(g, face([-84, 206], [30, 80]), { z: 1, kind: 'hex', pitch: mm(5), tone: 0x95_9a_a3, metal: 0.6 });
  for (const k of [0, 1]) {
    const s = supply(L, light);
    s.position.set(mm(-SUPPLY.x - SUPPLY.w), mm(2.4 + k * (SUPPLY.h + 1)), mm(0.6));
    g.add(s);
  }
  return g;
}
