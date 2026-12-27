/* oxlint-disable import/max-dependencies -- the plans of both kinds of card, and the kits for sheet metal and prints */
// The cooler of a server's graphics or neural card (docs/SERVER_RACK.md "The ladder of server parts"), in card3d's lying pose (gpu3d.ts's frame). It has no fan: a
// closed duct of sheet metal over the whole card, open at both ends, with its fins along it. The air of the server's fan wall goes in at the far end and out through the
// bracket's honeycomb (`npuback3d.ts`). The first tier: a dark duct, plain fins on a copper base with heat pipes. The second: a brushed duct with a machined band,
// closer fins on a vapour chamber over the whole card. A graphics card's face has long beads, a neural card's the grid of its array.
import { BoxGeometry, Mesh, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { BRANDS } from '@/core/render/brands';
import type * as brandsTypes from '@/core/render/brands';
import { SEG, instanced, rectBox, rod } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { hasStackedMemory } from '../cardform';
import type * as cardtypes from './cardtypes3d';
import { badgeTex, brushed, outlinePts, screws, shapeOf, slab } from './casekit3d';
import { SOCKET, gpuDie, lookOf, uvSpan } from './gpukit3d';
import { COOLER_FROM } from './niccopper';
import { npuLook, npuPlan } from './npu3d';
import { MM } from './pcbkit3d';
import { decalMat } from './pcbmask3d';

/** The duct's sheet, the machined band's rise over it. */
const SHEET = 1.2 * MM,
  RISE = 0.9 * MM;

/** A duct: its ends along the card, its sides, the depths of its face and of the PCB's underside, its finish. */
interface Duct {
  x: readonly [number, number];
  y: readonly [number, number];
  z: readonly [number, number];
  better: boolean;
  graphics: boolean;
  brand: brandsTypes.BrandId;
  shell: threeTypes.MeshStandardMaterial;
  band: threeTypes.MeshStandardMaterial;
  die: { x: number; y: number };
}

function ductOf(c: cardtypes.CardPlace, Zp: number, ct: number): Duct {
  const { kind, visual, f } = c,
    graphics = kind === 'gpu',
    better = hasStackedMemory(visual),
    tone = graphics ? lookOf(visual).shroud : npuLook(visual).shroud,
    finish = better ? { metalness: 0.7, roughness: 0.36, map: brushed() } : { metalness: 0.45, roughness: 0.5 };
  return {
    x: [f.x0 + COOLER_FROM, f.xe],
    y: [f.y0 + 110, f.end - 8],
    z: [Zp - ct, Zp],
    better,
    graphics,
    brand: graphics ? 'ocula' : 'synapta',
    shell: mat(tone, finish),
    band: mat(better ? 0x4e_53_60 : 0x3a_40_49, { metalness: 0.7, roughness: 0.34, map: brushed() }),
    die: graphics ? gpuDie(f) : npuPlan(f).die,
  };
}

/** The face and the two long sides: the ends stay open. */
function sheet(g: threeTypes.Group, d: Duct): void {
  const [xa, xb] = d.x,
    [ya, yb] = d.y,
    [zB, zT] = d.z,
    face = { x: xa, y: ya, w: xb - xa, h: yb - ya };
  const outline = shapeOf(outlinePts(face, 0));
  g.add(uvSpan(slab(outline, zB, zB + SHEET, d.shell, 5), 900));
  for (const y of [ya, yb - SHEET]) {
    g.add(rectBox({ x: xa, y, w: xb - xa, h: SHEET }, zB + SHEET - 2, zT - 0.4 * MM, d.shell));
  }
}

/** A raised strip on the face (z goes down from the face), its corners `round`. */
function raised(d: Duct, r: geometryTypes.RectLike, round: number): threeTypes.Mesh {
  const outline = shapeOf(outlinePts(r, round)),
    [zB] = d.z;
  return uvSpan(slab(outline, zB - RISE, zB + 6, d.better ? d.band : d.shell, 5), 700);
}

/** What stiffens the face and tells the two makers' cards apart: beads along the air, or the array's grid. */
function pattern(g: threeTypes.Group, d: Duct): void {
  const [xa, xb] = d.x,
    [ya, yb] = d.y,
    len = xb - xa;
  if (d.graphics) {
    const n = d.better ? 6 : 3,
      step = (yb - ya) / (n + 1);
    for (let k = 1; k <= n; k++) {
      const h = (d.better ? 2.4 : 5) * MM;
      g.add(raised(d, { x: xa + len * 0.42, y: ya + k * step - h / 2, w: len * 0.52, h }, h / 2));
    }
    return;
  }
  const side = (yb - ya) * 0.62,
    cell = side / 8,
    x0 = xb - side - 12 * MM,
    y0 = (ya + yb) / 2 - side / 2;
  g.add(raised(d, { x: x0 - 3 * MM, y: y0 - 3 * MM, w: side + 6 * MM, h: side + 6 * MM }, 2 * MM));
  const dark = mat(0x13_15_18, { metalness: 0.5, roughness: 0.5 }),
    cells = Array.from({ length: 64 }, (_, k) => ({
      x: x0 + ((k % 8) + 0.5) * cell,
      y: -(y0 + (Math.floor(k / 8) + 0.5) * cell),
      z: d.z[0] - RISE,
      sx: cell * 0.7,
      sy: cell * 0.7,
      sz: 0.5 * MM,
    }));
  g.add(instanced(new BoxGeometry(1, 1, 1), dark, cells));
}

/** The maker's name on the face near the bracket, and along the top edge. */
function names(g: threeTypes.Group, d: Duct): void {
  const [xa, xb] = d.x,
    [ya, yb] = d.y,
    [zB, zT] = d.z,
    ink = d.better && !d.graphics ? '#23262c' : '#d3d8e0',
    { accent } = BRANDS[d.brand].colors;
  const map = badgeTex(`passive:${d.brand}:${ink}`, 1024, 140, d.brand, ink, null, null, { h: 0.86 });
  if (!map) {
    return;
  }
  const print = decalMat(map, { rough: 0.35, metal: 0.4, cut: true }),
    // (large, as the print must still read on a tile of the shop)
    w = 104 * MM,
    onFace = new Mesh(new PlaneGeometry(w, (w * 140) / 1024).rotateX(Math.PI), print);
  onFace.position.set(xa + (xb - xa) * 0.22, -(ya + yb) / 2, zB - 0.4);
  const h = (zT - zB) * 0.6,
    onEdge = new Mesh(new PlaneGeometry((h * 1024) / 140, h).rotateX(Math.PI / 2), print);
  onEdge.position.set((xa + xb) / 2, -(yb + 0.6), (zB + zT) / 2);
  g.add(onFace, onEdge);
  if (d.better) {
    // (a painted line along the face's foot: nothing on this card gives light)
    const line = mat(Number.parseInt(accent.slice(1), 16), { roughness: 0.5 });
    g.add(rectBox({ x: xa + 6 * MM, y: ya + 5 * MM, w: xb - xa - 12 * MM, h: 1.2 * MM }, zB - 0.3 * MM, zB + 4, line));
  }
}

/** The base that takes the heat along the card, then the fins on it: thin plates along the air. */
function fins(g: threeTypes.Group, d: Duct): void {
  const [xa, xb] = [d.x[0] + 1.5 * MM, d.x[1] - 5 * MM],
    [ya, yb] = [d.y[0] + SHEET + 0.6 * MM, d.y[1] - SHEET - 0.6 * MM],
    zT = d.z[1] - 0.6 * MM,
    base = zT - (d.better ? 3.2 : 4.4) * MM,
    foot = d.z[0] + SHEET + 0.5 * MM,
    pitch = (d.better ? 1.6 : 2.4) * MM,
    copper = mat(0xc0_79_3a, { metalness: 0.9, roughness: 0.3 }),
    metal = mat(0xb9_ba_bf, { metalness: 0.8, roughness: 0.32 });
  if (d.better) {
    g.add(rectBox({ x: xa, y: ya, w: xb - xa, h: yb - ya }, base, zT, copper));
  } else {
    const half = 24 * MM;
    g.add(
      rectBox({ x: xa, y: ya, w: xb - xa, h: yb - ya }, base, base + 1.6 * MM, metal),
      rectBox({ x: d.die.x - half, y: d.die.y - half, w: 2 * half, h: 2 * half }, base + 1.6 * MM, zT, copper),
    );
    for (let k = 0; k < 4; k++) {
      const y = -(d.die.y + (k - 1.5) * 9 * MM),
        z = base + 3 * MM;
      g.add(rod({ a: [xa + MM, y, z], b: [xb + 2 * MM, y, z], r: 1.4 * MM, sides: SEG.pipe }, copper));
    }
  }
  const n = Math.floor((yb - ya) / pitch),
    plates = Array.from({ length: n + 1 }, (_, k) => ({
      x: (xa + xb) / 2,
      y: -(ya + ((yb - ya) * k) / n),
      z: (foot + base) / 2,
      sx: xb - xa,
      sy: 0.35 * MM,
      sz: base - foot,
    }));
  g.add(instanced(new BoxGeometry(1, 1, 1), metal, plates));
}

/** The far end: the lip that hooks in the server's card holder, and the power socket of a graphics card in its corner, its mouth to the fans. */
function tail(g: threeTypes.Group, d: Duct): void {
  const [, xb] = d.x,
    [ya, yb] = d.y,
    [zB, zT] = d.z,
    steel = mat(0x95_9a_a3, { metalness: 0.75, roughness: 0.4 });
  g.add(rectBox({ x: xb - 3 * MM, y: ya + 6 * MM, w: 7 * MM, h: 16 * MM }, zB - MM, zB, steel));
  if (!d.graphics) {
    return;
  }
  const black = mat(0x13_15_18, { roughness: 0.5 }),
    dark = mat(0x05_06_08, { roughness: 0.9 }),
    { w } = SOCKET,
    y0 = yb - SHEET - w - MM,
    z0 = zT - 5 * MM - SOCKET.h;
  g.add(rectBox({ x: xb - SOCKET.d, y: y0, w: SOCKET.d - 0.5 * MM, h: w }, z0, z0 + SOCKET.h, black));
  const pins = Array.from({ length: 8 }, (_, k) => ({
    x: xb - 0.4 * MM,
    y: -(y0 + w / 2 + ((k % 4) - 1.5) * 4.6 * MM),
    z: z0 + SOCKET.h / 2 + (k < 4 ? -1 : 1) * 2.1 * MM,
    sx: 0.4 * MM,
    sy: 3.2 * MM,
    sz: 3.2 * MM,
  }));
  g.add(instanced(new BoxGeometry(1, 1, 1), dark, pins));
}

/** The duct's screws, in the corners of its face and at its middle. */
function faceScrews(g: threeTypes.Group, d: Duct): void {
  const [xa, xb] = d.x,
    [ya, yb] = d.y,
    spots = [xa + 4 * MM, (xa + xb) / 2, xb - 9 * MM].flatMap((x) =>
      [ya + 10 * MM, yb - 4 * MM].map((y) => ({ x, y: -y, z: d.z[0] })),
    );
  g.add(screws(spots, 'z-', 1.7 * MM, mat(0x2a_2d_32, { metalness: 0.7, roughness: 0.4 })));
}

/** The cooler under the PCB, from its face at `Zp - ct` to the PCB's underside `Zp`. Returns the duct's material (`PartSkin`). */
export function passiveCooler(
  g: threeTypes.Group,
  c: cardtypes.CardPlace,
  { Zp, ct }: { Zp: number; ct: number },
): threeTypes.MeshStandardMaterial[] {
  const d = ductOf(c, Zp, ct);
  sheet(g, d);
  pattern(g, d);
  names(g, d);
  fins(g, d);
  tail(g, d);
  faceScrews(g, d);
  return [d.shell];
}
