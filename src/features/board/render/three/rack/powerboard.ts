// The board before a server's supplies (docs/render/rack.md "Inside a server").
import { Group } from 'three';
import { copper } from '../cooler/look';
import { block, capacitor, settled } from './kit';
import type * as kitTypes from './kit';
import { BOARD, SUPPLY } from './plan';
import { SUPPLY_Y } from './ports';
import { supplyFront } from './serverplan';

/** The board before the supplies: a socket for each one's edge, its capacitors, the copper bars to the mainboard. In the server's frame. */
export function powerBoard(L: kitTypes.Looks, d: number): Group {
  const g = new Group(),
    z1 = supplyFront(d) + 11,
    x0 = 100,
    x1 = SUPPLY.x + SUPPLY.w,
    metal = copper();
  g.name = 'server power board';
  g.add(block({ x: [x0, x1], y: [6.4, 8], z: [z1, z1 + 42] }, L.pcb));
  for (const y of SUPPLY_Y) {
    // (the socket's mouth looks to the rear: the supply's edge goes in)
    g.add(
      block({ x: [SUPPLY.x + 6, x1 - 6], y: [y + 0.4, y + 9], z: [z1 - 10, z1 + 5] }, L.plastic, 0.6),
      block({ x: [SUPPLY.x + 9, x1 - 9], y: [y + 3.2, y + 6.2], z: [z1 - 10.1, z1 - 10] }, L.dark),
    );
  }
  g.add(block({ x: [SUPPLY.x + 4, x1 - 4], y: [8, 56], z: [z1 + 3, z1 + 4.6] }, L.pcb));
  for (let k = 0; k < 5; k++) {
    g.add(...capacitor({ x: SUPPLY.x + 9 + k * 13.5, y: 8, z: z1 + 24, r: 5, h: 24 }, L));
  }
  for (const z of [z1 + 12, z1 + 28]) {
    const bar = [BOARD.x + BOARD.w - 14, x0 + 16] as const;
    g.add(
      block({ x: bar, y: [12, 13.6], z: [z, z + 9] }, metal),
      // (sleeved between its two bolted ends)
      block({ x: [bar[0] + 10, bar[1] - 10], y: [11.4, 14.2], z: [z - 0.6, z + 9.6] }, L.plastic, 0.6),
    );
    for (const x of [BOARD.x + BOARD.w - 9, x0 + 9]) {
      g.add(block({ x: [x - 4, x + 4], y: [8, 12], z: [z + 0.5, z + 8.5] }, metal));
    }
  }
  return settled(g);
}
