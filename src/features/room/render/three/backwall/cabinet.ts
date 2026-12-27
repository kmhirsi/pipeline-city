// What stands at the back wall before the full rack: a low cabinet of the room's black-brown wood with two sliding doors, two books and a plant on it, and an
// ink-wash picture over it.
import { Group } from 'three';
import { SEG, post, rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { board } from '../furniture/shapes';
import { oak } from '../furniture/textures';
import { print } from '../furniture/walls';
import { PAPER, STEEL, VENEER, VENEER_GRAIN } from '../palette';
import { aloe } from '../plants3d';
import { FLOOR_Y } from '../roomplan';
import { CABINET, PICTURE, along } from './plan';

/** Two books lying on the cabinet, the smaller on the bigger. */
function books(g: Group, x: number, top: number): void {
  let y = top;
  for (const [k, tone] of ([0x26_30_3d, PAPER] as const).entries()) {
    const h = 520 - k * 90,
      at = { x: x + k * 190, y: y - h, w: 5200 - k * 560, h };
    g.add(softBox(at, 1500 + k * 120, 5200 - k * 220, mat(tone, { roughness: 0.75 }), 40));
    y -= h;
  }
}

/** The cabinet, what is on it and the picture, in the wall's frame. */
export function lowCabinet(): Group {
  const { w, z, h, legs } = CABINET,
    x = along(CABINET.x, w),
    top = FLOOR_Y - legs - h,
    g = new Group(),
    wood = mat(0xff_ff_ff, { map: oak(VENEER, VENEER_GRAIN), roughness: 0.5 }),
    slot = mat(0x05_06_08, { roughness: 0.9 }),
    steel = mat(STEEL, { roughness: 0.45, metalness: 0.4 });
  g.name = 'low cabinet';
  g.add(board({ x, y: top, w, h }, [160, z - 200], wood));
  g.add(rectBox({ x: x + 240, y: top + 300, w: w - 480, h: h - 520 }, z - 200, z - 190, slot));
  const half = (w - 480) / 2;
  g.add(
    board({ x: x + 280, y: top + 340, w: half + 500, h: h - 600 }, [z - 190, z - 60], wood),
    board({ x: x + 240 + half - 40, y: top + 340, w: half, h: h - 600 }, [z - 60, z + 70], wood),
  );
  for (const lx of [x + 1300, x + w - 1300]) {
    for (const lz of [900, z - 1100]) {
      g.add(post({ x: lx, y: FLOOR_Y, z: lz, r: 230, h: legs, sides: SEG.drum }, steel));
    }
  }
  books(g, x + 2200, top);
  g.add(aloe(x + w - 3600, top, 3500));
  const frame = print({ ...PICTURE, x: along(PICTURE.x, PICTURE.w) }, 0, 'tall');
  frame.name = 'back print';
  g.add(frame);
  return g;
}
