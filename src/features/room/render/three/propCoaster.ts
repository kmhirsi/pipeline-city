// The cup's coaster (`propCup.ts`): a thick disc of fine cork, its top edge rolled, a ring pressed in near the edge, and its soft shadow on
// the desk. In mm, its foot at y = 0 (the desk top), its middle on the y axis.
import { LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { SEG, kept, paint, place } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { seeThrough } from '@/core/render/three/pick';
import { relief } from './furniture/textures';

/** The coaster is 6 mm thick: the cup stands on its top. */
export const COASTER_T = 6;
/** It is 84 mm across (8 mm round the cup's belly). */
const COASTER_R = 42;
/** The top edge's roll (its radius), where the pressed ring is, and how far out the shadow on the desk goes. */
const ROLL = 1.5,
  RING = 37.5,
  SHADE = 13;
/** How deep the cork's pits and its pressed ring are (`relief`, in the map's texels). */
const PIT = 2.2;

type Painter = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** A stream of the cork's own: the same grain at every load, and the room's stream stays as it is. */
function stream(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return s / 4_294_967_296;
  };
}

/** The side from the desk up: the foot's small bevel, the wall, the rolled edge in three steps, the flat top to the middle. */
function profile(): Vector2[] {
  const R = COASTER_R,
    T = COASTER_T,
    k = ROLL * (1 - Math.SQRT1_2);
  return [
    [R - 0.6, 0],
    [R, 0.6],
    [R, T - ROLL],
    [R - k, T - k],
    [R - ROLL, T],
    // (a step in from the roll: the flat top keeps its own normal)
    [R - ROLL - 0.4, T],
    [0, T],
  ].map(([r, y]) => new Vector2(r, y));
}

/** How far each point of the profile is from the middle, along the surface: the top, then the edge and the wall folded out flat round it. */
function unfolded(pts: readonly Vector2[]): number[] {
  const out = pts.map(() => 0);
  for (let j = pts.length - 2; j >= 0; j--) {
    const a = pts[j],
      b = pts[j + 1];
    out[j] = (out[j + 1] ?? 0) + (a && b ? a.distanceTo(b) : 0);
  }
  return out;
}

/** The disc, its map laid flat on the top and folded down over the edge and the wall (no pinch in the middle, grain on the side). */
function disc(): { g: LatheGeometry; span: number } {
  const pts = profile(),
    far = unfolded(pts),
    span = (far[0] ?? COASTER_R) + 0.5,
    g = new LatheGeometry(pts, SEG.lathe);
  const pos = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      k = (far[i % pts.length] ?? 0) / Math.max(1e-6, Math.hypot(x, z)) / (2 * span);
    uv.setXY(i, 0.5 + x * k, 0.5 + z * k);
  }
  return { g, span };
}

/** One crumb at a random place and turn: from `size` to three times that long (canvas units), and some two thirds as wide. */
function crumb(c: CanvasRenderingContext2D, next: () => number, size: number): void {
  const w = c.canvas.width,
    long = size * (1 + next() * 1.9);
  c.beginPath();
  c.ellipse(next() * w, next() * w, long, long * (0.55 + next() * 0.3), next() * Math.PI, 0, Math.PI * 2);
  c.fill();
}

/**
 * The cork's grains, `mm` canvas units a mm: flat crumbs of bark up to 2 mm long, each its own tan, pressed close; darker pores and pale
 * specks between them.
 */
function grains(c: CanvasRenderingContext2D, mm: number): void {
  const next = stream(11);
  for (let k = 0; k < 7500; k++) {
    c.fillStyle = `hsl(${30 + next() * 8} ${26 + next() * 14}% ${44 + next() * 18}%)`;
    crumb(c, next, 0.34 * mm);
  }
  for (let k = 0; k < 900; k++) {
    c.fillStyle = k % 3 === 0 ? 'rgba(238,214,176,0.5)' : `rgba(52,32,18,${0.35 + next() * 0.4})`;
    crumb(c, next, 0.13 * mm);
  }
}

/** A soft dark ring from `r0` to `r1` (canvas units) round the middle `m`, `a0` strong at `r0` and `a1` at `r1`. */
function shade(
  c: CanvasRenderingContext2D,
  m: number,
  [r0, r1, a0, a1]: readonly [number, number, number, number],
): void {
  const gr = c.createRadialGradient(m, m, r0, m, m, r1);
  gr.addColorStop(0, `rgba(30,18,10,${a0})`);
  gr.addColorStop(1, `rgba(30,18,10,${a1})`);
  c.fillStyle = gr;
  c.beginPath();
  c.arc(m, m, r1, 0, Math.PI * 2);
  c.arc(m, m, r0, 0, Math.PI * 2, true);
  c.fill();
}

/** The cork's map, `span` mm from its middle to its edge: the grains, the pressed ring, the cup's shade, and the wall darker down to the desk. */
const corkPainter =
  (span: number): Painter =>
  (c, w) => {
    const m = w / 2,
      mm = m / span;
    c.fillStyle = '#a07a50';
    c.fillRect(0, 0, w, w);
    grains(c, mm);
    // the pressed ring: a dark groove, the light on its outer lip
    c.lineWidth = 0.9 * mm;
    c.strokeStyle = 'rgba(44,27,14,0.62)';
    c.beginPath();
    c.arc(m, m, RING * mm, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 0.35 * mm;
    c.strokeStyle = 'rgba(244,222,188,0.3)';
    c.beginPath();
    c.arc(m, m, (RING + 0.75) * mm, 0, Math.PI * 2);
    c.stroke();
    // under the cup and round its foot; then the wall, from the roll down to the desk
    shade(c, m, [0, 22 * mm, 0.42, 0.42]);
    shade(c, m, [22 * mm, 32 * mm, 0.42, 0]);
    shade(c, m, [(COASTER_R - ROLL) * mm, m, 0, 0.22]);
  };

/** The shadow on the desk: full under the coaster's edge, gone `SHADE` mm out. */
const shadePainter: Painter = (c, w) => {
  const m = w / 2,
    edge = COASTER_R / (COASTER_R + SHADE),
    gr = c.createRadialGradient(m, m, 0, m, m, m);
  gr.addColorStop(0, 'rgba(0,0,0,0.62)');
  gr.addColorStop(edge - 0.03, 'rgba(0,0,0,0.62)');
  gr.addColorStop(edge + 0.3 * (1 - edge), 'rgba(0,0,0,0.26)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, w);
};

/** The soft shadow, a hair over the desk (and drawn nearer than it: the two never fight). */
function deskShade(): Mesh {
  const side = 2 * (COASTER_R + SHADE),
    soft = new MeshBasicMaterial({
      map: paint({ w: 64, h: 64 }, shadePainter),
      color: 0x00_00_00,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    m = new Mesh(new PlaneGeometry(side, side), soft);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.8;
  return seeThrough(m);
}

/** The cork's grains and their relief (`span`: the disc's, folded out). */
const corkSheets = kept((span: number) => {
  const map = paint({ w: 384, h: 384 }, corkPainter(span));
  return { map, normalMap: relief(map, PIT) };
});

/** The coaster and its shadow on the desk. */
export function coaster(): threeTypes.Object3D[] {
  const { g, span } = disc(),
    cork = mat(0xff_ff_ff, { ...corkSheets(span), roughness: 0.9, metalness: 0 });
  return [place(new Mesh(g, cork)), deskShade()];
}
