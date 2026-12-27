// The paper lanterns: the floating bedside drawer with its lantern, book and phone (`nightstand`), and the column lantern on the bench (`floorLantern`).
import { Group, Mesh, TorusGeometry, Vector2 } from 'three';
import { SEG, place, rectBox, rod, softBox } from '@/core/render/three/geometry';
import { cloth, mat } from '@/core/render/three/materials';
import { PAPER, STEEL, VENEER, VENEER_GRAIN } from '../palette';
import { FLOOR_LANTERN, FLOOR_Y, NIGHTSTAND } from '../roomplan';
import { board, floorShadow } from './shapes';
import { oak, weave } from './textures';
import { lanternBulb, lanternProfile, paperLathe, thinIndices, washiShade } from './washi';
import type { Material, MeshStandardMaterial, V3 } from './types';

/** A paper lantern: what holds it, its paper (glows with its bulb), its bulb's glow and where the bulb is (the light's place). */
export interface Lantern {
  root: Group;
  shade: MeshStandardMaterial;
  glow: MeshStandardMaterial;
  bulb: [number, number, number];
}
export type Bedside = Lantern;

/** A floating bedside drawer on the wall (black-brown, one flush push-open front in a shadow line), a paper lantern on a black wire stand, a book and a phone. */
export function nightstand(): Bedside {
  const g = new Group(),
    { x, w, z0, z1, top, h } = NIGHTSTAND,
    cx = x + w / 2,
    cz = (z0 + z1) / 2;
  const veneer = mat(0xff_ff_ff, { map: oak(VENEER, VENEER_GRAIN), roughness: 0.5 }),
    black = mat(STEEL, { roughness: 0.45, metalness: 0.3 });
  // the box on the wall, the drawer's front nearly flush in it, a dark gap round the front
  g.add(board({ x, y: top, w, h }, [z0, z1], veneer));
  g.add(
    rectBox({ x: x + 180, y: top + 180, w: w - 360, h: h - 360 }, z1 - 40, z1 + 6, mat(0x05_06_08, { roughness: 0.9 })),
  );
  g.add(board({ x: x + 210, y: top + 210, w: w - 420, h: h - 420 }, [z1 - 40, z1 + 10], veneer));
  const lantern = bedsideLantern(g, black);
  bedsideBook(g);
  // (it floats: its shadow on the floor is soft and faint)
  g.add(floorShadow([cx, cz + 300], [w * 1.3, (z1 - z0) * 1.4], { k: 0.3 }));
  return { root: g, ...lantern };
}

/**
 * The bedside lantern: a paper round on bamboo ribs, open top and bottom (a black wire ring at each), on a wire stand of three legs; it glows
 * from the bulb inside.
 */
function bedsideLantern(g: Group, black: Material): Omit<Lantern, 'root'> {
  const { x, z0, z1, top, lamp } = NIGHTSTAND,
    lx = x + lamp.dx,
    lz = (z0 + z1) / 2 + lamp.dz,
    legH = 300,
    sh = lamp.h - legH,
    rb = 0.5 * lamp.r,
    rt = 0.42 * lamp.r,
    y0 = -top + legH;
  // (a round paper is as far from its bulb all over: one even glow, dimmer only toward its edge)
  const shade = washiShade(
    { w: 512, h: 256, squash: 0.8, ribs: 20, rib: 1.5, seams: 4, seed: 71 },
    { at: 0.5, reach: 1, fill: 1, mean: 1 },
  );
  const { yb, yt } = bedsidePaper(g, shade, { R: lamp.r, sh, rb, rt, at: [lx, y0, lz] });
  for (const [r, y] of [
    [rb, yb],
    [rt, yt],
  ] as const) {
    const ring = place(new Mesh(new TorusGeometry(r, 26, SEG.tube, SEG.lathe), black));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(lx, y, lz);
    ring.castShadow = false; // (from a bulb inside it, a wire's shadow is a wide loop on the wall the menu stands on)
    g.add(ring);
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4,
      c = Math.cos(a),
      s = Math.sin(a);
    const a1: [number, number, number] = [lx + c * (rb + 260), -top + 20, lz + s * (rb + 260)];
    g.add(rod({ a: a1, b: [lx + c * rb, yb, lz + s * rb], r: 24, sides: SEG.cord }, black));
  }
  const by = y0 + sh / 2;
  const glow = lanternBulb(g, [lx, by, lz]);
  return { shade, glow, bulb: [lx, by, lz] };
}

/**
 * The bedside lantern's paper at `at`, `R` round, `sh` tall, its rims `rb` and `rt` round; the heights of its two rims. The side keeps its
 * ends and its bends (at most `SEG.latheProfile` points); the frame's rings keep their place on it (`paperLathe`).
 */
function bedsidePaper(
  g: Group,
  shade: Material,
  p: { R: number; sh: number; rb: number; rt: number; at: V3 },
): { yb: number; yt: number } {
  const full = lanternProfile(p.R, p.sh, { rBottom: p.rb, rTop: p.rt }),
    prof = thinIndices(full, SEG.latheProfile).map((i) => full[i] ?? new Vector2());
  const lantern = place(new Mesh(paperLathe(prof), shade));
  lantern.position.set(...p.at);
  g.add(lantern);
  return { yb: p.at[1] + (prof[0]?.y ?? 0), yt: p.at[1] + (prof.at(-1)?.y ?? 0) };
}

/** A hardcover lying flat on the drawer (linen boards over a cream page block, its spine east), the phone on it, a little turned. */
function bedsideBook(g: Group): void {
  const { x, w, z0, z1, top } = NIGHTSTAND,
    cx = x + w / 2,
    cz = (z0 + z1) / 2;
  const bx0 = cx + 950,
    bx1 = x + w - 100,
    bz0 = cz - 1900,
    bz1 = cz + 2100,
    bh = 420,
    linen = cloth(0xff_ff_ff, { map: weave('#8d8a80', { repeat: [2, 2] }), roughness: 0.85 });
  g.add(
    softBox({ x: bx0, y: top - 55, w: bx1 - bx0, h: 55 }, bz0, bz1, linen, 20),
    softBox({ x: bx0, y: top - bh, w: bx1 - bx0, h: 55 }, bz0, bz1, linen, 20),
  );
  g.add(
    rectBox(
      { x: bx0 + 50, y: top - bh + 50, w: bx1 - bx0 - 160, h: bh - 100 },
      bz0 + 70,
      bz1 - 70,
      mat(PAPER, { roughness: 0.9 }),
    ),
  );
  g.add(softBox({ x: bx1 - 170, y: top - bh, w: 170, h: bh }, bz0, bz1, linen, 70));
  const phone = new Group(),
    alu = mat(0x2a_2d_32, { metalness: 0.7, roughness: 0.35 }),
    glass = mat(0x05_06_08, { roughness: 0.06, metalness: 0.1 });
  phone.add(
    softBox({ x: -700, y: -150, w: 1400, h: 150 }, -1425, 1425, alu, 60),
    softBox({ x: -665, y: -162, w: 1330, h: 24 }, -1390, 1390, glass, 10),
  );
  phone.position.set(cx + 2200, -(top - bh), cz + 100);
  phone.rotation.y = 0.18;
  g.add(phone);
}

/**
 * The paper column lantern on the bench (`FLOOR_LANTERN`): a short column of the same washi on thin rings, tucked in to a slim rim at each
 * end, open at the top, on a black wire foot of three legs; its bulb on a stem up the middle, its paper glowing with it.
 */
export function floorLantern(): Lantern {
  const g = new Group(),
    { x, z, r: R, legs, on } = FLOOR_LANTERN,
    bulbAt = 0.5;
  const black = mat(STEEL, { roughness: 0.45, metalness: 0.3 });
  // (a column's paper is lit unevenly by its one bulb: brightest at the bulb's height, the two ends dimmer)
  const shade = washiShade(
    { w: 256, h: 320, squash: 0.39, ribs: 14, rib: 1.7, seams: 3, seed: 29 },
    { at: bulbAt, reach: 0.6, fill: 0.35, mean: 0.8 },
  );
  const prof = floorLanternSide(),
    y0 = -on + legs,
    col = place(new Mesh(paperLathe(prof), shade));
  col.position.set(x, y0, z);
  g.add(col);
  const by = y0 + FLOOR_LANTERN.h * bulbAt,
    rims = { r0: prof[0]?.x ?? 0, rTop: prof.at(-1)?.x ?? 0, y0, by };
  floorLanternStand(g, black, rims);
  floorLanternRims(g, rims);
  const glow = lanternBulb(g, [x, by, z]);
  // (its contact shadow lies on the bench's top)
  g.add(floorShadow([x, z], [R * 2.6, R * 2.6], { k: 0.35, lift: FLOOR_Y - on + 30 }));
  return { root: g, shade, glow, bulb: [x, by, z] };
}

/** The floor lantern's shoulders: how much of its height each takes, and its rim's radius of the column's. */
const SHOULDER = { h: 0.07, rim: 0.93, steps: 8 };

/**
 * The floor lantern's side, bottom to top: a straight column whose paper tucks in to a smaller ring at each end (a soft shoulder, not a cut
 * tube). `SHOULDER.steps` profile steps a shoulder, the rest along the straight side (the frame's rings are on the paper's maps).
 */
function floorLanternSide(): Vector2[] {
  const { r: R, h: H } = FLOOR_LANTERN,
    m = SEG.floorLanternProfile - 1,
    { h, rim, steps } = SHOULDER,
    s = h * H,
    prof: Vector2[] = [];
  for (let k = 0; k <= m; k++) {
    const end = Math.min(k, m - k),
      // (how far into the lantern from its nearer rim)
      inY = end < steps ? (s * end) / steps : s + ((H / 2 - s) * (end - steps)) / (m / 2 - steps),
      tuck = (1 - rim) * Math.max(0, 1 - inY / s) ** 2.2;
    prof.push(new Vector2(R * (1 - tuck), k <= m / 2 ? inY : H - inY));
  }
  return prof;
}

/**
 * The floor lantern's two rims: a slim band of dark steel round each end of the paper, over the stand's wire ring (the paper is pasted to it).
 * A material of their own: the stand's merged mesh keeps its place in the light bake.
 */
function floorLanternRims(g: Group, s: { r0: number; rTop: number; y0: number }): void {
  const { x, z, h: H } = FLOOR_LANTERN,
    band = mat(STEEL, { roughness: 0.5, metalness: 0.35 });
  for (const [r, y] of [
    [s.r0, s.y0],
    [s.rTop, s.y0 + H],
  ] as const) {
    const rim = place(new Mesh(new TorusGeometry(r + 10, 55, SEG.tube, SEG.lathe), band));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, y, z);
    g.add(rim);
  }
}

/**
 * The floor lantern's wire: a ring round each rim (`r0` the bottom's at `y0`, `rTop` the top's), its three legs to the top it stands on, and
 * a cross of wire in the bottom ring that holds the bulb's stem (the bulb at `by`, at the middle).
 */
function floorLanternStand(g: Group, black: Material, s: { r0: number; rTop: number; y0: number; by: number }): void {
  const { x, z, h: H, on: fl } = FLOOR_LANTERN,
    { r0, y0 } = s;
  for (const [r, y] of [
    [r0, y0],
    [s.rTop, y0 + H],
  ] as const) {
    const ring = place(new Mesh(new TorusGeometry(r, 30, SEG.tube, SEG.lathe), black));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y, z);
    g.add(ring);
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.9,
      c = Math.cos(a),
      sn = Math.sin(a);
    const a1: [number, number, number] = [x + c * (r0 + 500), -fl + 20, z + sn * (r0 + 500)];
    g.add(rod({ a: a1, b: [x + c * r0, y0, z + sn * r0], r: 30, sides: SEG.cord }, black));
  }
  g.add(
    rod({ a: [x - r0, y0, z], b: [x + r0, y0, z], r: 22, sides: SEG.thinTube }, black),
    rod({ a: [x, y0, z - r0], b: [x, y0, z + r0], r: 22, sides: SEG.thinTube }, black),
    rod({ a: [x, y0, z], b: [x, s.by - 400, z], r: 40, sides: SEG.cord }, black),
  );
}
