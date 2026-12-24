// The grilles the facade's shader draws on a quad (`shaderRoof.ts`, `Kind.Grille`): louvres in a frame, fans under their guards, a tank's
// staves in their hoops, a duct's flanged lengths. A quad's uv runs in metres from its corner; its look is its size, which grille it is,
// and a count. Two triangles each: the detail costs the shader, not the mesh.
import type { Color } from 'three';
import { Kind, wallsOf } from './basics';
import type { Mass } from './mass';
import type { Rect, V3 } from './types';

/** Which grille a quad is (the shader reads it from the look). */
export enum Grille {
  Louvre = 0,
  Fan = 1,
  Staves = 2,
  Duct = 3,
  /** Glass over a lit room (`c`: the room's light, `n`: panes across, `s`: the room's seed). */
  Glass = 4,
  /** A lamp's lens, or `n` bulbs in a row (`c`: their light). */
  Lens = 5,
  Pads = 6,
  Planks = 7,
  /** Open steel work, the rest cut away: a ladder (`n` 0) or a frame's cross braces (`n` 1). */
  Bars = 8,
}

/** A grille's casing's paint, which grille it is, how many stand side by side along its width (fans), and a seed (glass). */
export interface GrilleLook {
  c: number | Color;
  g: Grille;
  n?: number;
  s?: number;
}

/** A ground point (x, z). */
type XZ = readonly [number, number];

/** How far a grille's quad stands proud of the face it lies on (m), so the two do not fight for the depth. */
const PROUD = 0.03;

/** A grille on the quad a, b, c, d (counter-clockwise seen from its front; a to b is its width), its normal n. */
function quad(
  m: Mass,
  [ps, n]: readonly [readonly [V3, V3, V3, V3], V3],
  { c, g, n: count = 1, s: seed = 0 }: GrilleLook,
): void {
  const [a, b, , d] = ps,
    w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
    h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  m.set(c, Kind.Grille, { look: [w, h, g, count], seed }).quad(ps, n, [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ]);
}

/** A rect and the heights a grille on it runs between. */
type Span = readonly [r: Rect, y0: number, y1: number];

/** A grille flat on the rect r at height y, its width along x (along z, if r is deeper than wide). */
export function onTop(m: Mass, [r, y]: readonly [r: Rect, y: number], look: GrilleLook): void {
  const at = (x: number, z: number): V3 => [x, y + PROUD, z],
    ps: [V3, V3, V3, V3] = [at(r.x0, r.z1), at(r.x1, r.z1), at(r.x1, r.z0), at(r.x0, r.z0)];
  const [a, b, c, d] = ps;
  quad(m, [r.z1 - r.z0 > r.x1 - r.x0 ? [b, c, d, a] : ps, [0, 1, 0]], look);
}

/** A wall's face: from its left foot to its right foot (seen from outside), from y0 up to y1, `out` proud of the wall. */
interface Face {
  feet: readonly [XZ, XZ];
  ys: readonly [number, number];
  out?: number;
}

/** A grille on a wall's face. */
export function onWall(m: Mass, { feet: [a, b], ys, out = PROUD }: Face, look: GrilleLook): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n: V3 = [(a[1] - b[1]) / len, 0, (b[0] - a[0]) / len],
    at = ([x, z]: XZ, y: number): V3 => [x + n[0] * out, y, z + n[2] * out];
  quad(m, [[at(a, ys[0]), at(b, ys[0]), at(b, ys[1]), at(a, ys[1])], n], look);
}

/** A grille on the window's side of the rect r (its z1 wall), from y0 up to y1. */
export function onFront(m: Mass, [r, y0, y1]: Span, look: GrilleLook): void {
  const feet: [XZ, XZ] = [
    [r.x0, r.z1],
    [r.x1, r.z1],
  ];
  onWall(m, { feet, ys: [y0, y1] }, look);
}

/** A box whose four walls and top are each a grille (a duct's lengths), from y0 up to y1. */
export function grilleBox(m: Mass, [r, y0, y1]: Span, look: GrilleLook): void {
  for (const [a, b] of wallsOf(r)) {
    const feet: [XZ, XZ] = [
      [a[0], a[2]],
      [b[0], b[2]],
    ];
    onWall(m, { feet, ys: [y0, y1], out: 0 }, look);
  }
  onTop(m, [r, y1 - PROUD], look);
}
