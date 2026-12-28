// The shelf for PCs (docs/ROOM_PLACES.md): an open frame of the room's steel with boards of its smoked oak, as deep as the largest case, at a bay's wall. It
// comes with the bay's first PC. The light bake has no map for it: the light grid and the back wall's lamps light it, as they do the racks' things.
import { Group } from 'three';
import { gridLit } from '@/core/render/three/lightgrid';
import { mat } from '@/core/render/three/materials';
import { lampLit, lampLitUnder } from '../backwall/lamplit';
import { STEEL } from '../palette';
import { SHELF } from '../spots';
import type * as spotTypes from '../spots';
import { wood } from './carcass';
import { smokedOak } from './oak';
import { board } from './shapes';
import type { Material } from './types';

/** A rail's height and depth, the frame's feet (a rubber pad under each post), and how far a board's edge stands in from the frame's. */
const RAIL = { h: 240, d: 150 } as const,
  FOOT = { h: 70, over: 40 } as const,
  IN = 30;

type Span = readonly [number, number];

/** A box of the shelf's own frame: x, heights over the floor, and off the wall. */
const bar = ([[x0, x1], [y0, y1], z]: readonly [Span, Span, Span], m: Material) =>
  board({ x: x0, y: -y1, w: x1 - x0, h: y1 - y0 }, z, m);

/** The posts on their feet, and the frame's rails: round the top, and under each board from `tops`. */
function frame(high: number, tops: readonly number[]): Group {
  const g = new Group(),
    steel = mat(STEEL, { roughness: 0.45, metalness: 0.4 }),
    rubber = mat(0x0c_0c_0e, { roughness: 0.95 }),
    { w, z0, z1, post } = SHELF,
    levels = [high, ...tops.map((t) => t - SHELF.board)];
  for (const s of [-1, 1]) {
    const x = (s * (w - post)) / 2,
      across: Span = [x - post / 2, x + post / 2];
    for (const z of [z0, z1 - post]) {
      g.add(bar([across, [FOOT.h, high], [z, z + post]], steel));
      g.add(
        bar(
          [
            [across[0] - FOOT.over, across[1] + FOOT.over],
            [0, FOOT.h],
            [z - FOOT.over, z + post + FOOT.over],
          ],
          rubber,
        ),
      );
    }
    for (const y of levels) {
      g.add(
        bar(
          [
            [x - RAIL.d / 2, x + RAIL.d / 2],
            [y - RAIL.h, y],
            [z0 + post, z1 - post],
          ],
          steel,
        ),
      );
    }
  }
  const inner: Span = [-w / 2 + post, w / 2 - post];
  for (const y of levels) {
    for (const z of [z0 + 60, z1 - 60 - RAIL.d]) {
      g.add(bar([inner, [y - RAIL.h, y], [z, z + RAIL.d]], steel));
    }
  }
  return g;
}

/** The shelf of a bay, in its place in the room. `foot`: with its lowest board (none: something else stands there). */
export function pcShelf({ at, boards }: spotTypes.Bay, foot = true): Group {
  const oak = smokedOak(),
    { w, z0, z1, post } = SHELF,
    tops = SHELF.tops.slice(foot ? 0 : 1, boards),
    g = frame(SHELF.h[boards], tops);
  for (const top of tops) {
    g.add(
      wood(
        bar(
          [
            [-w / 2 + post, w / 2 - post],
            [top - SHELF.board, top],
            [z0 + IN, z1 - IN],
          ],
          oak,
        ),
      ),
    );
  }
  g.position.set(at.x, at.y, at.z);
  g.rotation.y = at.turn;
  return g;
}

/** What stands at the walls with the PCs takes the room's light at its own place (`gridLit`), and the back wall's two lamps. */
export function wallLit(root: Group): void {
  lampLitUnder(root, (m) => gridLit(lampLit(m)));
}
