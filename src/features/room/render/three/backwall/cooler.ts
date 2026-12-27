// The air conditioner's indoor unit, high on the back wall: a long white body with a rounded front, the intake over it, the outlet's flap under it, its status
// light; the trunk that takes its pipes along the wall to the corner.
import { Color, Group, Vector2 } from 'three';
import { rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { shapeOf, slab } from '@/features/board/render/three/casekit3d';
import { NEON } from '../palette';
import { COOLER, TRUNK, along } from './plan';

/** The unit's side, from the wall's foot round the front to the wall's top: z out of the wall, y up from the body's foot. */
function side(): Vector2[] {
  const { h, d } = COOLER;
  return [
    [0, 260],
    [d * 0.42, 60],
    [d * 0.8, 620],
    [d * 0.95, 1500],
    [d, 2700],
    [d * 0.97, h - 900],
    [d * 0.9, h - 260],
    [d * 0.78, h],
    [0, h],
  ].map(([z = 0, y = 0]) => new Vector2(z, y));
}

/** The unit and its trunk, in the wall's frame. */
export function coolerUnit(): Group {
  const { y, w, h, d } = COOLER,
    x = along(COOLER.x, w),
    g = new Group(),
    white = mat(0xb9_ba_bf, { roughness: 0.42 }),
    dark = mat(0x13_15_18, { roughness: 0.8 }),
    body = slab(shapeOf(side()), 0, w, white, 90);
  g.name = 'cooler';
  // (the side is drawn in z and y: the body turns to run along the wall)
  body.rotation.y = -Math.PI / 2;
  body.position.set(x + w, -(y + h), 0);
  g.add(body);
  // the intake's slats over it, the flap under its front
  for (let k = 0; k < 7; k++) {
    g.add(rectBox({ x: x + 700, y: y - 12, w: w - 1400, h: 16 }, 380 + k * 380, 560 + k * 380, dark));
  }
  const flap = softBox({ x: x + 900, y: -90, w: w - 1800, h: 180 }, -650, 650, white, 60);
  flap.rotation.x = 0.62;
  flap.position.y = -(y + h - 380);
  flap.position.z = d * 0.68;
  g.add(flap);
  const led = mat(0x13_15_18, { roughness: 0.4, emissive: new Color(NEON), emissiveIntensity: 0.9 });
  g.add(softBox({ x: x + 1300, y: y + h - 1700, w: 260, h: 70 }, d * 0.955, d * 0.985, led, 20));
  const end = along(TRUNK.x1);
  g.add(softBox({ x: end, y: TRUNK.y, w: x - end + 40, h: TRUNK.h }, 0, TRUNK.d, white, 60));
  return g;
}
