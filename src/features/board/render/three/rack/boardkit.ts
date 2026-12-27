// What a server's board is built with: rects and boxes given in mm, in board space (`TOP_Z` its top, the layout's y from its rear edge to its front).
import type * as threeTypes from 'three';
import type * as geometryTypes from '@/core/render/three/geometry';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { block } from './kit';
import { mm } from './plan';

/** The board's top, in board space (units). */
export const TOP_Z = BOARD_Z;
/** The two CPUs' middles across the board, and a heatsink: across, along the air, its middle from the board's rear edge, its height. */
export const CPUS = [76, 229] as const,
  SINK = { w: 78, d: 104, y: 150, h: 60 } as const;

/** A part's rect on the board, in units: its middle and its size in mm. */
export const at = (x: number, y: number, { w, d }: { w: number; d: number }): geometryTypes.RectLike => ({
  x: mm(x - w / 2),
  y: mm(y - d / 2),
  w: mm(w),
  h: mm(d),
});

/** A box on the board, from `z0` to `z1` units over its top. */
export const boardBox = (
  r: { x: number; y: number; w: number; h: number },
  [z0, z1]: readonly [number, number],
  m: threeTypes.Material,
): threeTypes.Mesh =>
  block(
    {
      x: [r.x / mm(1), (r.x + r.w) / mm(1)],
      y: [-(r.y + r.h) / mm(1), -r.y / mm(1)],
      z: [(TOP_Z + z0) / mm(1), (TOP_Z + z1) / mm(1)],
    },
    m,
  );

/** A finned block on the board: its base and its fins along the air. */
export function fins(
  g: threeTypes.Group,
  o: { x: number; y: number; w: number; d: number; h: number; pitch: number },
  m: threeTypes.Material,
): void {
  const n = Math.round(o.w / o.pitch),
    z0 = mm(4);
  const base = at(o.x, o.y, o);
  g.add(boardBox(base, [z0, z0 + mm(5)], m));
  for (let k = 0; k < n; k++) {
    const x = o.x - o.w / 2 + 0.3 + (k * (o.w - 0.6)) / (n - 1);
    g.add(boardBox(at(x, o.y, { w: 0.6, d: o.d }), [z0 + mm(5), z0 + mm(o.h)], m));
  }
}
