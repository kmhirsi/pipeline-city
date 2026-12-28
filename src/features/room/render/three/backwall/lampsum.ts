// The light of the back wall's two lamps on a flat that looks one way, worked out on the page: `lamplit.ts` has the same sums in a shader. The PCs at the walls
// take it so (`core/render/three/pclight.ts`): their materials are not the room's to patch.
import { Vector3, Vector4 } from 'three';
import type * as threeTypes from 'three';
import { CEIL_Y } from '../roomplan';
import { ON_WALL, RACK_LAMP_LIGHT, WALL_LAMP, WALL_LAMP_LIGHT } from './lamplit';
import { RACK_LAMP } from './plan';

const FROM = new Vector3(RACK_LAMP.x, -CEIL_Y, RACK_LAMP.z),
  AIM = new Vector3(RACK_LAMP.aim.x, -RACK_LAMP.aim.y, RACK_LAMP.aim.z).sub(FROM).normalize(),
  EDGE = Math.cos(RACK_LAMP.cone);
const TO = new Vector3(),
  AT = new Vector4();

/** GLSL's own. */
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function add(out: threeTypes.Color, light: threeTypes.Color, k: number): void {
  out.r += light.r * k;
  out.g += light.g * k;
  out.b += light.b * k;
}

/** Adds to `out` what the two lamps give a flat at `at` (world) that looks along `n`. */
export function addLamps(out: threeTypes.Color, at: Readonly<threeTypes.Vector3>, n: threeTypes.Vector3): void {
  TO.subVectors(FROM, at);
  const d = Math.max(TO.length(), 1);
  TO.divideScalar(d);
  add(out, RACK_LAMP_LIGHT.value, (smooth(EDGE, 1, -TO.dot(AIM)) * Math.max(0, TO.dot(n))) / (d * d));
  const within = smooth(0, 1, ON_WALL.value.dot(AT.set(at.x, at.y, at.z, 1)));
  if (within > 0) {
    TO.set(WALL_LAMP.x, (WALL_LAMP.y + at.y) / 2, WALL_LAMP.z).sub(at);
    const off = Math.max(TO.length(), 5000);
    add(out, WALL_LAMP_LIGHT.value, (within * Math.max(0, TO.normalize().dot(n))) / (off * off));
  }
}
