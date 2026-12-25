// The room's backpack (clutter3d.ts sets it down): a soft canvas daypack, half empty, slumped by the desk's drawer unit and turned toward the
// room. Sewn as a real one is (backpackcut.ts has the cut and the slump): a front panel, a gusset and a back panel in terracotta canvas
// over a darker base cloth, piped seams, a front pocket, a brass zip over the arch and one across the pocket with leather pulls, a webbing
// grab handle, padded shoulder straps, a leather lash tab. Scenery at its real size: nothing answers a click.
import { Box3, Group, Mesh } from 'three';
import type * as threeTypes from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEG, kept, paint, place } from '@/core/render/three/geometry';
import { cloth, mat } from '@/core/render/three/materials';
import { reseed, rnd, seedNow } from './furniture/seed';
import { woven } from './furniture/textures';
import { FLOOR_Y } from './roomplan';
import {
  BODY,
  CUT,
  POCKET,
  backZ,
  band,
  cutRows,
  frontZ,
  level,
  mix,
  pocketZ,
  rail,
  rim,
  round,
  sheet,
  slab,
} from './backpackcut';
import type * as cutTypes from './backpackcut';

type P2 = cutTypes.P2;
type P3 = cutTypes.P3;

/** The pack's stuffs: the canvas, the darker base cloth, the trim (webbing, zip tape, piping), the zips' brass, the leather. */
const STUFFS = ['canvas', 'base', 'trim', 'brass', 'hide'] as const;
type Stuff = (typeof STUFFS)[number];
/** The pack's parts by their stuff, each a geometry in room units. */
type Parts = Record<Stuff, threeTypes.BufferGeometry[]>;

/** The canvas's, the base cloth's and the leather's colour. */
const CANVAS = '#96503a',
  BASE = '#3e2b25',
  HIDE = '#b8834e';
/** The depth of the main zip on the gusset (mm): nearer the front seam than the back one. */
const ZIP = 12;

/** The stations across a panel's half (each a share of the half width): close at the seam, where the panel's shoulder turns. */
const HALF = [1, 0.99, 0.96, 0.9, 0.8, 0.62, 0.36, 0.12];
const FRONT = [...HALF.map((u) => -u), ...HALF.toReversed()],
  REAR = [1, 0.96, 0.85, 0.5, 0, -0.5, -0.85, -0.96, -1],
  SIDE = [0, 0.25, 0.5, 0.75, 1];
/** The body's levels (each a place on the outline's east half): under the base corners, up the sides by height, over the arch. */
const UNDER = [-Math.PI / 2, -1.35, -1.1, -0.85, -0.6, -0.4],
  HEIGHTS = [CUT.base, 98, 124, 150, 176, 200, 222, 242, 260, 280, 304, 328, 350],
  OVER = [0.88, 1.04, 1.18, 1.3, 1.4, 1.48, 1.54, Math.PI / 2];
const LEVELS = [...UNDER, ...HEIGHTS.map((y) => level(BODY, y)), ...OVER];

/** A station round the pack: from the outline's half width `x` at the height `y` (`run`: the outline's length up to there), a point of the cut. */
type Station = (x: number, y: number, run: number) => cutTypes.Stitch;
/** The gusset's stations on side `s` (-1 west, 1 east): from the back seam to the front one on the west, the other way on the east. */
const gusset = (s: number): Station[] =>
  SIDE.map((f): Station => (x, y, run) => {
    const z = mix(frontZ(s * x, y), backZ(s * x, y), s > 0 ? f : 1 - f);
    return { p: [s * x, y, z], uv: [z, run] };
  });
/** The stations round the pack, eastward across the front: the west gusset, the front panel, the east gusset, the back panel. */
const STATIONS: Station[] = [
  ...gusset(-1),
  ...FRONT.map((u): Station => (x, y) => ({ p: [u * x, y, frontZ(u * x, y)], uv: [u * x, y] })),
  ...gusset(1),
  ...REAR.map((u): Station => (x, y) => ({ p: [u * x, y, backZ(u * x, y)], uv: [u * x + 300, y] })),
];

/** The body's rows: at each level the outline's half width, its height and its length up to there. */
function rows(): P3[] {
  const out: P3[] = [];
  for (const t of LEVELS) {
    const [x, y] = rim(BODY, t),
      prev = out.at(-1);
    out.push([x, y, prev ? prev[2] + Math.hypot(x - prev[0], y - prev[1]) : 0]);
  }
  return out;
}

/** A line round the outline from `t0` to `t1` in `n` steps, its depth from `z0` to `z1`: a band on it lies on the gusset. */
function hoop([t0, t1]: P2, [z0, z1]: P2, n: number): cutTypes.Frame[] {
  const pts = Array.from({ length: n + 1 }, (_, i): P3 => {
    const [x, y] = rim(BODY, mix(t0, t1, i / n));
    return [x, y, mix(z0, z1, i / n)];
  });
  return rail(pts, [0, 0, Math.sign(t1 - t0)]);
}

/** The body: one surface, its rows up to the base line in the base cloth, the rest in canvas; and its piped seams. */
function body(parts: Parts): void {
  const all = sheet(rows(), STATIONS, ([x, y, run], at) => at(x, y, run)),
    cols = STATIONS.length;
  parts.base.push(cutRows(all, cols, [0, UNDER.length]));
  parts.canvas.push(cutRows(all, cols, [UNDER.length, LEVELS.length - 1]));
  all.dispose();
  // the seams: round the front panel and the back panel above the base, and along the base cloth's top across the front and the sides
  const from = level(BODY, CUT.base),
    pipe = round(2.3, SEG.thinTube),
    [x, y] = rim(BODY, from),
    line = STATIONS.slice(0, SIDE.length * 2 + FRONT.length).map((at) => at(x, y, 0).p);
  parts.trim.push(
    band(hoop([from, Math.PI - from], [CUT.seam, CUT.seam], 44), pipe),
    band(hoop([from, Math.PI - from], [CUT.back, CUT.back], 36), pipe),
    band(rail(line, [0, 1, 0]), pipe),
  );
}

/** A zip's lip of tape on side `s`, `w` from the chain's middle to its edge (mm): it stands a little proud of the cloth. */
function lip(w: number, s: number): P2[] {
  const out: P2[] = [
    [s * w, 0.2],
    [s * (w - 1.8), 2.2],
    [s * 1.9, 1.7],
  ];
  return s < 0 ? out : out.toReversed();
}
/** A zip's chain: a low brass ridge. */
const CHAIN: P2[] = [
  [-1.5, 1.1],
  [0, 1.7],
  [1.5, 1.1],
];

/** A zip along a line: two lips of tape and the chain between them. */
function zip(parts: Parts, line: cutTypes.Frame[], w: number): void {
  parts.trim.push(band(line, lip(w, -1)), band(line, lip(w, 1)));
  parts.brass.push(band(line, CHAIN));
}

/** The main zip over the arch, from one side to the other, and its two sliders by the east shoulder, each with a leather pull that hangs down the side. */
function mainZip(parts: Parts): void {
  const end = level(BODY, 186);
  zip(parts, hoop([end, Math.PI - end], [ZIP, ZIP], 36), 8.5);
  for (const [t, dz] of [
    [1, 9],
    [1.052, -9],
  ] as const) {
    parts.brass.push(band(hoop([t, t + 0.046], [ZIP, ZIP], 1), slab(4.2, [1.2, 5.4])));
    parts.hide.push(band(hoop([t + 0.02, t - 0.13], [ZIP, ZIP + dz], 3), slab(3.2, [3, 4.6])));
  }
}

/** The front pocket's rings (each a share of its outline, in to its middle) and the places round it (it closes at its base). */
const RINGS = [1, 0.97, 0.9, 0.78, 0.58, 0.32, 0],
  ROUND = Array.from({ length: 29 }, (_, i) => -Math.PI / 2 + (i / 28) * Math.PI * 2);

/** The pocket's point at `t` round its outline, the share `k` of the way out of its middle. */
function pocketAt(t: number, k: number): P3 {
  const [ox, oy] = rim(POCKET, t),
    x = mix(POCKET.x, ox, k),
    y = mix(POCKET.y, oy, k);
  return [x, y, pocketZ(x, y)];
}

/** The front pocket: a patch of canvas that swells off the front panel, piped round, with a zip across its top and the zip's slider and pull. */
function pocket(parts: Parts): void {
  parts.canvas.push(
    sheet(RINGS, ROUND, (k, t) => {
      const p = pocketAt(t, k);
      return { p, uv: [p[0] + 57, p[1] + 31] };
    }),
  );
  const edge = ROUND.map((t) => pocketAt(t, 1));
  parts.trim.push(band(rail(edge, [0, 0, 1]), round(1.7, SEG.thinTube)));
  const zy = POCKET.y + 46,
    across = (x0: number, x1: number, n: number) =>
      rail(
        Array.from({ length: n + 1 }, (_, i): P3 => [mix(x0, x1, i / n), zy, pocketZ(mix(x0, x1, i / n), zy)]),
        [0, 1, 0],
      );
  zip(parts, across(-66, 66, 10), 6.5);
  parts.brass.push(band(across(50, 61, 1), slab(4, [1.2, 5])));
  const pull = [0, 1, 2, 3].map((i): P3 => [56, zy - 2 - 11 * i, pocketZ(56, zy - 2 - 11 * i)]);
  parts.hide.push(band(rail(pull, [1, 0, 0]), slab(3.2, [3, 4.6])));
}

/** The grab handle: a loop of webbing sewn in at the top by the back seam, flopped a little forward. */
function handle(parts: Parts): void {
  const pts = Array.from({ length: 13 }, (_, i): P3 => {
    const f = (i / 12) * Math.PI;
    return [-36 * Math.cos(f), CUT.h - 6 + 32 * Math.sin(f) ** 0.85, CUT.back + 14 + 12 * Math.sin(f)];
  });
  parts.trim.push(band(rail(pts, [0, 0, 1]), slab(11, [-1.3, 1.3])));
}

/** A shoulder strap's padded section (mm across, mm thick): flat with round edges. */
const PAD: P2[] = [
  [-28, 0],
  [-22, 4.5],
  [22, 4.5],
  [28, 0],
  [22, -4.5],
  [-22, -4.5],
  [-28, 0],
];

/** The shoulder straps on the back panel: each a canvas pad from the top, then webbing down to the base's corner. */
function straps(parts: Parts): void {
  for (const s of [-1, 1]) {
    const at = (f: number): P3 => {
      const x = s * (34 + 88 * f ** 1.2),
        y = 384 - 342 * f;
      return [x, y, backZ(x, y) - 6 - 6 * Math.sin(Math.PI * f)];
    };
    const line = (f0: number, f1: number, n: number) =>
      rail(
        Array.from({ length: n + 1 }, (_, i) => at(mix(f0, f1, i / n))),
        [1, 0, 0],
      );
    parts.canvas.push(band(line(0, 0.7, 8), PAD));
    parts.trim.push(band(line(0.68, 1, 4), slab(12, [-1.2, 1.2])));
  }
}

/** The lash tab: a leather diamond on the front over the pocket, with its two slots. */
function lashTab(parts: Parts): void {
  const y0 = 296,
    r = 18,
    d = Math.SQRT1_2;
  const diagonal = [-1, -0.5, 0, 0.5, 1].map((f): P3 => [f * r * d, y0 + f * r * d, frontZ(f * r * d, y0 + f * r * d)]);
  parts.hide.push(band(rail(diagonal, [-d, d, 0]), slab(r, [0.2, 1.9])));
  for (const x of [-5.5, 5.5]) {
    const slot = [-7, 0, 7].map((dy): P3 => [x, y0 + dy, frontZ(x, y0 + dy)]);
    parts.trim.push(
      band(rail(slot, [-1, 0, 0]), [
        [-1.2, 3],
        [1.2, 3],
      ]),
    );
  }
}

/** The leather's grain (the lash tab, the zips' pulls): tan, with fine pores. */
function leather(): threeTypes.Texture | null {
  return paint({ w: 64, h: 64, repeat: [1, 1] }, (c, w, h) => {
    c.fillStyle = HIDE;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(60,30,10,${0.05 + rnd() * 0.08})`;
      c.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
    }
  });
}

const canvasWeave = kept(() => woven(CANVAS, { repeat: [1, 1] })),
  baseWeave = kept(() => woven(BASE, { repeat: [1, 1] }));

/** The stuffs' materials. The trim is the family's near black (webbing, zip tape and piping are that on most packs). */
function stuffs(): Record<Stuff, threeTypes.Material> {
  const canvas = cloth(0xff_ff_ff, { ...canvasWeave(), sheenColor: 0x8a_5a_48 });
  // (the canvas's weave draws from the shared stream as the old pack's did; the base cloth's and the leather's leave the stream where it stood)
  const keep = seedNow(),
    base = cloth(0xff_ff_ff, { ...baseWeave(), sheenColor: 0x4e_40_3a }),
    hide = mat(0xff_ff_ff, { map: leather(), roughness: 0.82 });
  reseed(keep);
  return {
    canvas,
    base,
    trim: cloth(0x1d_1e_22, { sheenColor: 0x4a_40_3a }),
    brass: mat(0xd4_af_5f, { metalness: 0.85, roughness: 0.38 }),
    hide,
  };
}

/**
 * The backpack: set down by the drawer unit (its west face at `ped`), its back toward it and turned toward the room, so the room's view
 * shows its front. It stands on the floor and touches the unit; it goes into neither.
 */
export function backpack(ped: number): Group {
  const parts: Parts = { canvas: [], base: [], trim: [], brass: [], hide: [] };
  body(parts);
  pocket(parts);
  mainZip(parts);
  handle(parts);
  straps(parts);
  lashTab(parts);
  const pack = new Group(),
    stuff = stuffs();
  for (const k of STUFFS) {
    const sewn = mergeGeometries(parts[k], false);
    pack.add(place(new Mesh(sewn, stuff[k])));
  }
  pack.rotation.y = -Math.PI / 2 + 0.45;
  pack.position.set(ped - 3000, -FLOOR_Y, 8000);
  pack.updateMatrixWorld(true);
  const bb = new Box3().setFromObject(pack, true);
  pack.position.x += ped - 20 - bb.max.x;
  pack.position.y += -FLOOR_Y - bb.min.y;
  pack.position.z += 8000 - (bb.min.z + bb.max.z) / 2;
  pack.name = 'backpack';
  return pack;
}
