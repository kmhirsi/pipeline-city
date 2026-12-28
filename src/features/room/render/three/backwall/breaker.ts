// The breaker panel on the back wall: a flush steel cabinet, its door with a window over the row of breakers, its lock, the label the electrician left.
import { Group, Mesh, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { SEG, drum, paint, rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { PRINTED } from '../furniture/walls';
import { MAIN_SWITCH } from '../palette';
import { BREAKERS, along } from './plan';

/** The breakers in the window: how many, one's width. */
const N = 12,
  WIDE = 360;

/** The row of breakers behind the window: a body each, its lever up, the main switch at the west end. */
function breakers(g: Group, [x, y, z]: readonly [number, number, number]): void {
  const body = mat(0xd6_d1_c2, { roughness: 0.6 }),
    lever = mat(0x13_15_18, { roughness: 0.5 }),
    main = mat(MAIN_SWITCH, { roughness: 0.5 });
  for (let k = 0; k < N; k++) {
    const at = { x: x + k * WIDE, y, w: WIDE - 26, h: 1300 };
    g.add(rectBox(at, z, z + 60, body));
    g.add(rectBox({ x: at.x + 90, y: y + 330, w: at.w - 180, h: 360 }, z + 60, z + 150, k === N - 1 ? main : lever));
  }
}

/** The label under the window: the circuits' names, a line each. */
function label(): threeTypes.Texture | null {
  return paint({ w: 256, h: 192 }, (c, w, h) => {
    c.fillStyle = '#d6d1c2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2a2d32';
    c.font = '600 17px "Segoe UI", "DejaVu Sans", sans-serif';
    for (const [k, line] of ['1 Light', '2 Sockets', '3 Kitchen', '4 Heating', '5 Desk', '6 Spare'].entries()) {
      c.fillText(line, 14, 28 + k * 28);
      c.fillRect(14, 34 + k * 28, w - 28, 1);
    }
  });
}

/** The panel, in the wall's frame. */
export function breakerPanel(): Group {
  const { y, w, h, d } = BREAKERS,
    x = along(BREAKERS.x, w),
    g = new Group(),
    steel = mat(0x4e_53_60, { roughness: 0.5, metalness: 0.2 }),
    door = mat(0x58_5d_6b, { roughness: 0.45, metalness: 0.2 }),
    dark = mat(0x05_06_08, { roughness: 0.9 }),
    slot = { x: x + (w - N * WIDE) / 2 - 120, y: y + 1500, w: N * WIDE + 214, h: 1660 };
  g.name = 'breaker panel';
  g.add(softBox({ x, y, w, h }, 0, d - 150, steel, 60));
  // (the door in four pieces round its window)
  const gap = 170,
    r = { x: x + gap, y: y + gap, w: w - 2 * gap, h: h - 2 * gap },
    z = [d - 150, d] as const;
  g.add(
    softBox({ ...r, h: slot.y - r.y }, ...z, door, 30),
    softBox({ ...r, y: slot.y + slot.h, h: r.y + r.h - slot.y - slot.h }, ...z, door, 30),
    rectBox({ x: r.x, y: slot.y, w: slot.x - r.x, h: slot.h }, ...z, door),
    rectBox({ x: slot.x + slot.w, y: slot.y, w: r.x + r.w - slot.x - slot.w, h: slot.h }, ...z, door),
    rectBox(slot, d - 150, d - 145, dark),
  );
  breakers(g, [slot.x + 120, slot.y + 180, d - 145]);
  const text = new Mesh(new PlaneGeometry(2100, 1575), mat(0xff_ff_ff, { map: label(), ...PRINTED, roughness: 0.8 }));
  text.position.set(slot.x + 1050, -(slot.y + slot.h + 1500), d + 6);
  g.add(text);
  // the lock on the door's free side
  const lock = mat(0xb9_ba_bf, { metalness: 0.85, roughness: 0.32 });
  g.add(drum({ x: x + w - 700, y: y + h * 0.62, z0: d, z1: d + 70, r: 170, sides: SEG.disc }, lock));
  return g;
}
