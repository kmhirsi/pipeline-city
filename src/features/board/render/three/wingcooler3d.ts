// The cooler of the sparrow's 32 lane card (docs/BRAND_CHOICE.md "suzume"), in card3d's lying pose: a flat grey plate over the card, and 32 small blocks of fins on it,
// one for each lane. It has no fan, no light and no power plug: the slot feeds the card, and the air of the case cools it.
import { BoxGeometry, Mesh, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { SEG, instanced, rectBox, rod, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import type * as cardtypes from './cardtypes3d';
import { badgeTex, brushed, screws, tiled } from './casekit3d';
import { gpuDie } from './gpukit3d';
import { MM } from './pcbkit3d';
import { decalMat } from './pcbmask3d';

/** The blocks along the card and across it; the fins of each; the plate's depth (it carries the name on its free strip). */
const COLS = 8,
  ROWS = 4,
  FINS = 6,
  PLATE = 3 * MM,
  STRIP = 15 * MM;

/** The space of the blocks: the plate's rectangle without the strip of the name, and the depths of the fins' ends. */
interface Field {
  x0: number;
  y0: number;
  cw: number;
  ch: number;
  z0: number;
  z1: number;
}

function blocks(g: threeTypes.Group, f: Field, m: threeTypes.Material): void {
  const gap = 2.4 * MM,
    w = f.cw - gap,
    h = f.ch - gap,
    feet: Parameters<typeof instanced>[2][number][] = [],
    fins: typeof feet = [];
  for (let k = 0; k < COLS * ROWS; k++) {
    const x = f.x0 + ((k % COLS) + 0.5) * f.cw,
      y = -(f.y0 + (Math.floor(k / COLS) + 0.5) * f.ch);
    feet.push({ x, y, z: f.z1 - 0.8 * MM, sx: w, sy: h, sz: 1.6 * MM });
    for (let i = 0; i < FINS; i++) {
      const dy = ((i + 0.5) / FINS - 0.5) * h;
      fins.push({ x, y: y + dy, z: (f.z0 + f.z1) / 2, sx: w, sy: 0.8 * MM, sz: f.z1 - f.z0 });
    }
  }
  const cube = new BoxGeometry(1, 1, 1);
  g.add(instanced(cube, m, feet), instanced(cube, m, fins));
}

/** The cooler under the PCB, from its face at `Zp - ct` to the PCB's underside `Zp`. Returns the plate's material (`PartSkin`). */
export function wingCooler(
  g: threeTypes.Group,
  { f }: cardtypes.CardPlace,
  { Zp, ct }: { Zp: number; ct: number },
): threeTypes.MeshStandardMaterial[] {
  const grey = mat(0x8a_8d_92, { metalness: 0.72, roughness: 0.46, map: tiled(brushed(), 1, 1) }),
    dark = mat(0x4e_53_60, { metalness: 0.7, roughness: 0.45 }),
    copper = mat(0xc0_79_3a, { metalness: 0.9, roughness: 0.3 }),
    r = { x: f.x0 + 14 * MM, y: f.y0 + 5 * MM, w: f.xe - f.x0 - 18 * MM, h: f.end - f.y0 - 7 * MM },
    zB = Zp - 2.4 * MM - PLATE,
    die = gpuDie(f),
    half = 17 * MM;
  g.add(
    rectBox({ x: die.x - half, y: die.y - half, w: 2 * half, h: 2 * half }, zB + PLATE - 2, Zp - 0.4 * MM, copper),
    softBox(r, zB, zB + PLATE, grey, 5),
  );
  // one flat pipe along the strip under the name carries the heat to the far blocks
  const field = { x: r.x + 3 * MM, w: r.w - 6 * MM, y: r.y + 2 * MM, h: r.h - STRIP - 2 * MM },
    pipeY = -(field.y + field.h + 2.4 * MM);
  g.add(
    rod(
      {
        a: [r.x + 6 * MM, pipeY, zB - 0.6 * MM],
        b: [r.x + r.w - 6 * MM, pipeY, zB - 0.6 * MM],
        r: 1.7 * MM,
        sides: SEG.pipe,
      },
      copper,
    ),
  );
  blocks(g, { x0: field.x, y0: field.y, cw: field.w / COLS, ch: field.h / ROWS, z0: Zp - ct, z1: zB }, dark);
  const map = badgeTex('wing', 1024, 140, 'suzume', '#1b1d21', null, null, { h: 0.86 });
  if (map) {
    const w = 78 * MM,
      name = new Mesh(
        new PlaneGeometry(w, (w * 140) / 1024).rotateX(Math.PI),
        decalMat(map, { rough: 0.5, metal: 0.3, cut: true }),
      );
    name.position.set(r.x + r.w / 2, -(r.y + r.h - STRIP / 2 + 1.6 * MM), zB - 0.5);
    g.add(name);
  }
  const holes = [r.x + 4 * MM, r.x + r.w - 4 * MM].map((x) => ({ x, y: -(r.y + r.h - 4 * MM), z: zB }));
  g.add(screws(holes, 'z-', 1.5 * MM, mat(0x2a_2d_32, { metalness: 0.7, roughness: 0.4 })));
  return [grey];
}
