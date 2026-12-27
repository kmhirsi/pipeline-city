// The room's few things about in 3D, kept tidy: a backpack set down against the desk's drawer unit (`backpack3d.ts`), the power strip in the
// cable tray under the desk (its leads up through the grommet, its own lead down to a wall socket: `striplead3d.ts`).
// Plain scenery at real sizes (layout x and y, y down from the ceiling side; z out of the back wall), nothing answers a click.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { pvcMat } from '@/core/render/three/cordmats';
import { SEG, softBox, tube } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { backpack } from './backpack3d';
import { TRAY } from './roomplan';
import { stripLead } from './striplead3d';

/** Room units per millimetre. */
const MM = 18.7;

/** A point in room units or millimetres. */
type V3 = readonly [number, number, number];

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

  return g;
}
