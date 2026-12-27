// What a server's board is built with: rects and boxes given in mm, in board space (`TOP_Z` its top, the layout's y from its rear edge to its front).
import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as geometryTypes from '@/core/render/three/geometry';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { block } from './kit';
import { BOARD, DEPTHS, mm } from './plan';
import { BOARD_TOP } from './serverplan';

/** The board's top, in board space (units). */
export const TOP_Z = BOARD_Z;

/** A group in board space (x east, y north, z up) laid flat in the server's frame: its north edge to the rear. */
export function laid(): Group {
  const g = new Group();
  g.rotation.x = -Math.PI / 2;
  g.position.set(mm(BOARD.x), mm(BOARD_TOP) - BOARD_Z, mm(DEPTHS.board - BOARD.d));
  return g;
}

/** A part's rect on the board, in units: its middle and its size in mm. */
export const at = (x: number, y: number, { w, d }: { w: number; d: number }): geometryTypes.RectLike => ({
  x: mm(x - w / 2),
  y: mm(y - d / 2),
  w: mm(w),
  h: mm(d),
});

/** A box on the board, from `z0` to `z1` units over its top. */
export const boardBox = (
  r: geometryTypes.RectLike,
  [z0, z1]: readonly [number, number],
  { m, round = 0 }: { m: threeTypes.Material; round?: number },
): threeTypes.Mesh =>
  block(
    {
      x: [r.x / mm(1), (r.x + r.w) / mm(1)],
      y: [-(r.y + r.h) / mm(1), -r.y / mm(1)],
      z: [(TOP_Z + z0) / mm(1), (TOP_Z + z1) / mm(1)],
    },
    m,
    round,
  );

/** A finned block on the board, from `foot` mm over it: its base (`base` mm) and its fins along the air, `h` mm over all, each `thick` mm. */
export function fins(
  g: threeTypes.Group,
  o: {
    x: number;
    y: number;
    w: number;
    d: number;
    h: number;
    pitch: number;
    foot?: number;
    base?: number;
    thick?: number;
  },
  m: threeTypes.Material,
): void {
  const { foot = 1, base = 3, thick = 0.6 } = o,
    n = Math.round(o.w / o.pitch),
    z0 = mm(foot);
  g.add(boardBox(at(o.x, o.y, o), [z0, z0 + mm(base)], { m }));
  for (let k = 0; k < n; k++) {
    const x = o.x - o.w / 2 + thick / 2 + (k * (o.w - thick)) / (n - 1);
    g.add(boardBox(at(x, o.y, { w: thick, d: o.d }), [z0 + mm(base), z0 + mm(o.h)], { m }));
  }
}
