// The light grid's file (`grid.bin`; `src/core/render/three/lightgrid.ts` reads it): each group's light on the six faces of each point, as half floats. A point inside a
// thing (the bed, the bookcase) has no light of its own: it takes its neighbours', so nothing near it turns dark.
import { DataUtils } from 'three';

/** One group's light, a colour for each side of each point (`bake.py`); which points lie in the open air; and how many points there are on each axis. */
export interface GridLight {
  groups: readonly Float32Array[];
  open: Uint8Array;
  size: readonly [number, number, number];
}

/** For each point the points it takes its light from: itself, or the nearest ring of open ones. */
export function donors(open: Uint8Array, [nx, ny, nz]: GridLight['size']): number[][] {
  const at = (i: number): [number, number, number] => [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))],
    far = (a: number, b: number): number => {
      const p = at(a),
        q = at(b);
      return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
    },
    all = Array.from({ length: nx * ny * nz }, (_, i) => i),
    lit = all.filter((i) => open[i] === 1);
  return all.map((i) => {
    if (open[i] === 1) {
      return [i];
    }
    const near = Math.min(...lit.map((j) => far(i, j)));
    return lit.filter((j) => far(i, j) === near);
  });
}

/** The mean of the numbers `light` has at `from`, as a half float. */
function meanOf(light: Float32Array, from: readonly number[]): number {
  let sum = 0;
  for (const i of from) {
    sum += light[i] ?? 0;
  }
  return DataUtils.toHalfFloat(Math.min(65_504, sum / from.length));
}

/** The file's half floats: group by group, side by side, point by point. */
export function gridFile({ groups, open, size }: GridLight): Uint16Array {
  const from = donors(open, size),
    numbers = from.flatMap((list) => [0, 1, 2].map((c) => list.map((i) => 3 * i + c))),
    n = numbers.length;
  return Uint16Array.from(
    groups.flatMap((light) =>
      Array.from({ length: light.length }, (_, i) => meanOf(light.subarray(i - (i % n)), numbers[i % n] ?? [])),
    ),
  );
}
