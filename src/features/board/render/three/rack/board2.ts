// What the second server board has of its own besides the parts in `boardplan.ts` (docs/render/rack.md "The tiers"), in board space (`boardkit.ts`). It has no chipset:
// the processors carry all the lanes, and those that no slot takes end in two rows of cable sockets where the chipset was.
import type { Group } from 'three';
import { at, boardBox } from './boardkit';
import type { Looks } from './kit';
import { mm } from './plan';

/** The mask of each board, its copper under it, the edge of the slab. */
export const GREEN = { slab: 0x0f_2a_1f, mask: '#0b2018', trace: '#1c4a38' } as const,
  BLACK = { slab: 0x14_18_1d, mask: '#12161b', trace: '#26313a' } as const;

/** All the cable sockets, for the print round them (mm on the board). */
export const LANES = { x: 265, y: 36, w: 60, d: 42 } as const;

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
