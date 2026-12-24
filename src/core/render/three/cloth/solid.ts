// The solids a cloth lies on (docs/render/cloth.md), as signed distance functions in millimetres: below 0 inside, above it the distance out.
// A garment's colliders are stand-ins for the furniture, a little rounder than the meshes they stand for. Pure maths.

export type Sdf = (x: number, y: number, z: number) => number;

/** A point (x, y, z). */
export type Point = readonly [number, number, number];

export const sphere =
  ([cx, cy, cz]: Point, r: number): Sdf =>
  (x, y, z) =>
    Math.hypot(x - cx, y - cy, z - cz) - r;

export const floor =
  (y0: number): Sdf =>
  (_x, y) =>
    y - y0;

/** The outward direction at a point: the distance's gradient, by central differences. */
export function gradient(f: Sdf, [x, y, z]: Point, out: [number, number, number]): [number, number, number] {
  const e = 0.25,
    gx = f(x + e, y, z) - f(x - e, y, z),
    gy = f(x, y + e, z) - f(x, y - e, z),
    gz = f(x, y, z + e) - f(x, y, z - e),
    l = Math.hypot(gx, gy, gz);
  if (l < 1e-12) {
    out[0] = 0;
    out[1] = 1;
    out[2] = 0;
  } else {
    out[0] = gx / l;
    out[1] = gy / l;
    out[2] = gz / l;
  }
  return out;
}
