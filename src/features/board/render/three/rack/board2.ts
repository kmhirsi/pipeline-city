// What stands on the second server board in place of the first one's parts (docs/render/rack.md "The tiers"), in board space (`boardkit.ts`). It has no chipset: the
// processors carry all the lanes, and those that no slot takes end in a row of cable sockets. One chip runs the server, with its memory inside. More, smaller regulators.
import type { Group } from 'three';
import { crystal, inductor, pkg } from '../pcbkit3d';
import { TOP_Z, at, boardBox, fins } from './boardkit';
import type { Looks } from './kit';
import { mm } from './plan';

/** The mask of this board, black, and its copper under it. */
export const BLACK = { slab: 0x14_18_1d, mask: '#12161b', trace: '#26313a' } as const;

/** The regulators before a processor at `x`: ten small phases, their switches under a taller block of thin bright fins. `y`, `sink`: the rows' places. */
export function phases(g: Group, L: Looks, { x, y, sink }: { x: number; y: number; sink: number }): void {
  for (let k = 0; k < 10; k++) {
    inductor(g, at(x - 33.3 + k * 7.4, y, { w: 6.4, d: 8.4 }), { z: TOP_Z, h: mm(4.6), value: 'R10' });
  }
  fins(g, { x, y: sink, w: 74, d: 10, h: 17, pitch: 2.4 }, L.bright);
}

/** The sockets for cables that carry lanes to the front bays: each a metal cage with its slot up, in two rows. */
export function laneSockets(g: Group, L: Looks): void {
  for (const y of [24, 46]) {
    for (const x of [250, 280]) {
      g.add(
        boardBox(at(x, y, { w: 25, d: 9.4 }), [0, mm(8.6)], { m: L.bright }),
        boardBox(at(x, y, { w: 22.6, d: 6.6 }), [mm(8.6), mm(8.7)], { m: L.plastic }),
        boardBox(at(x, y, { w: 19.6, d: 1.6 }), [mm(8.7), mm(8.8)], { m: L.dark }),
        // (what a finger presses to free the plug)
        boardBox(at(x, y + 6, { w: 9, d: 2.4 }), [mm(4), mm(8.2)], { m: L.touch }),
      );
    }
  }
}

/** The one chip that runs the server, its two flash chips (one is the spare), the network chip, the clock. `y0`: the board's rear edge. */
export function keeper(g: Group, y0: number): void {
  pkg(g, at(66, y0 + 44, { w: 27, d: 27 }), { z: TOP_Z, h: mm(2.2), lines: ['BMC', '2700', 'DDR5 IN'] });
  for (const y of [38, 54]) {
    pkg(g, at(90, y0 + y, { w: 8, d: 6 }), { z: TOP_Z, h: mm(1.4), lines: ['FLASH'] });
  }
  pkg(g, at(24, y0 + 40, { w: 13, d: 13 }), { z: TOP_Z, h: mm(1.2), lines: ['25G PHY'] });
  crystal(g, at(42, y0 + 36, { w: 5, d: 3.2 }), { z: TOP_Z, h: mm(1), value: '25.000' });
}
