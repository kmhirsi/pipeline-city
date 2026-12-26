// The room's few things about in 3D, kept tidy: a backpack set down against the desk's drawer unit (`backpack3d.ts`), the power strip in the
// cable tray under the desk (its leads up through the grommet, its own lead down to a wall socket: `striplead3d.ts`), two books on the bench by
// the glass.
// Plain scenery at real sizes (layout x and y, y down from the ceiling side; z out of the back wall), nothing answers a click.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { pvcMat } from '@/core/render/three/cordmats';
import { SEG, rectBox, softBox, tube } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { backpack } from './backpack3d';
import { PAPER } from './palette';
import { BENCH, FLOOR_LANTERN, TRAY } from './roomplan';
import { stripLead } from './striplead3d';

/** Room units per millimetre. */
const MM = 18.7;

/** A point in room units or millimetres. */
type V3 = readonly [number, number, number];

/** A book: its width, thickness and depth, its cover's and pages' materials, its turn about its middle. */
interface Book {
  size: V3;
  cover: threeTypes.Material;
  pages: threeTypes.Material;
  turn: number;
}

/** A book lying flat, its bottom at the layout height of `at`: a cloth cover and the page block showing on three sides. */
function flatBook([x, y, z]: V3, { size: [w, h, d], cover, pages, turn }: Book): Group {
  const g = new Group();
  g.add(
    softBox({ x: -w / 2, y: -h, w, h: h * 0.16 }, -d / 2, d / 2, cover, 20),
    softBox({ x: -w / 2, y: -h * 0.16, w, h: h * 0.16 }, -d / 2, d / 2, cover, 20),
  );
  g.add(rectBox({ x: -w / 2 + 60, y: -h * 0.86, w: w - 100, h: h * 0.72 }, -d / 2 + 60, d / 2 - 60, pages));
  g.add(softBox({ x: -w / 2, y: -h, w: 180, h }, -d / 2, d / 2, cover, 40));
  g.rotation.y = turn;
  g.position.set(x, -y, z);
  return g;
}

/** A pile of books from the layout height of `at` up, each its own size and colour, set a little askew. */
function pile(
  [x, y, z]: V3,
  books: readonly (readonly [w: number, h: number, d: number, colour: number, turn: number])[],
): Group {
  const g = new Group(),
    pages = mat(PAPER, { roughness: 0.9 });
  let top = y;
  for (const [w, h, d, colour, turn] of books) {
    const cover = mat(colour, { roughness: 0.75 });
    g.add(flatBook([x, top, z], { size: [w * MM, h * MM, d * MM], cover, pages, turn }));
    top -= h * MM;
  }
  return g;
}

/** Where the power strip lies in the tray: its west end, its bottom (layout y), its back, front-to-back middle and sizes. */
interface Strip {
  sx: number;
  base: number;
  sz: number;
  mid: number;
  grommet: { x: number; z: number };
  under: number;
  /** The plastics of the strip's body and of the leads up to the grommet. */
  shell: threeTypes.Material;
  lead: threeTypes.Material;
}

/** The power strip in the cable tray: four plugs, their leads up into the grommet's sleeve. */
function strip(g: Group, { sx, base, sz, mid, grommet, under, shell, lead }: Strip): void {
  const sl = 330 * MM,
    sw = 55 * MM,
    sh = 45 * MM;
  g.add(softBox({ x: sx, y: base - sh, w: sl, h: sh }, sz, sz + sw, shell, 200));
  for (let k = 0; k < 4; k++) {
    const px = sx + (40 + k * 75) * MM,
      top = base - sh - 32 * MM,
      cx = px + 22 * MM;
    g.add(softBox({ x: px, y: top, w: 45 * MM, h: 32 * MM }, sz + 6 * MM, sz + 48 * MM, lead, 120));
    const up: V3[] = [
      [cx, -top, mid],
      [cx + (grommet.x - cx) * 0.5, -(top - 160), (mid + grommet.z) / 2],
      [grommet.x + (k - 1.5) * 80, -(under + 200), grommet.z],
    ];
    g.add(tube(up, { r: 60, sides: SEG.cord }, lead));
  }
}

/**
 * The strip's own lead out of the tray's back and down the wall to the free socket of the mains plate on the building's column (the glass is behind
 * the rest of the desk): a real plug in it and a cord that hangs to it (`striplead3d.ts`).
 */
function socket(g: Group, { sx, base, mid, under }: Strip): void {
  g.add(stripLead({ sx, base, mid, under }));
}

/**
 * The things round the desk (`ped`: the x of the drawer unit's west face; `under`: the desk top's underside, layout y; `grommet`: where the
 * cables go down through the top, over the tray).
 */
export function mess(ped: number, under: number, grommet: { x: number; z: number }): Group {
  const g = new Group();
  g.add(backpack(ped));

  const sw = 55 * MM,
    sz = (TRAY.z0 + TRAY.z1) / 2 - sw / 2;
  const at: Strip = {
    sx: grommet.x - 1200,
    base: under + TRAY.drop + TRAY.h - 60,
    sz,
    mid: sz + sw / 2,
    grommet,
    under,
    shell: mat(0x1d_1e_22, { roughness: 0.45 }),
    lead: pvcMat(0x13_15_18),
  };
  strip(g, at);
  socket(g, at);

  // ---- books: two on the bench by the glass, between the lantern and the aloe, their short ends to the room ----
  g.add(
    pile(
      [FLOOR_LANTERN.x + FLOOR_LANTERN.r + 1900, BENCH.top, (BENCH.z0 + BENCH.z1) / 2],
      [
        [200, 24, 135, 0x26_30_3d, Math.PI / 2 - 0.1],
        [190, 16, 130, PAPER, Math.PI / 2 + 0.08],
      ],
    ),
  );

  return g;
}
