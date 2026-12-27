// The two lamps fixed to the room: the wall sconce by the door (`sconce`) and the downlight in the ceiling (`downlight`).
import { Color, Group, SpotLight } from 'three';
import { SEG, place, post, rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { OPAL, kelvin } from '../palette';
import { CEIL_Y, DOWNLIGHT, SCONCE, WEST_X } from '../roomplan';
import type { Material, MeshStandardMaterial } from './types';

/**
 * The wall sconce north of the door (`SCONCE`): a slim black box off the west wall on a plate, open at both ends; a warm glow in each opening
 * and the two spots (2700 K) it stands for, one up and one down the plaster.
 */
export function sconce(): { root: Group; glow: MeshStandardMaterial; up: SpotLight; down: SpotLight } {
  const g = new Group(),
    { z, y } = SCONCE,
    xs = WEST_X,
    h = 4200,
    w = 1500,
    d = 1500,
    x0 = xs + 700,
    black = mat(0x1d_1e_22, { metalness: 0.3, roughness: 0.5 });
  // (in the wall's plane: 2D y down, z along the wall; x out of the wall into the room)
  g.add(
    softBox({ x: xs, y: y - 900, w: 120, h: 1800 }, z - 500, z + 500, black, 30),
    rectBox({ x: xs + 120, y: y - 200, w: x0 - xs - 120, h: 400 }, z - 200, z + 200, black),
  );
  g.add(softBox({ x: x0, y: y - h / 2, w: d, h }, z - w / 2, z + w / 2, black, 60));
  const glow = mat(0x13_15_18, { roughness: 0.6, emissive: new Color(kelvin(2700)), emissiveIntensity: 0 });
  for (const gy of [y - h / 2 - 10, y + h / 2 - 10]) {
    g.add(rectBox({ x: x0 + 160, y: gy, w: d - 320, h: 20 }, z - w / 2 + 160, z + w / 2 - 160, glow));
  }
  // the two spots, each out of its opening along the wall: a cone up to the ceiling, a wider one down, its head turned a little to the door
  // (`lean`: along z, a part of the way down)
  const spot = (dy: number, angle: number, lean: number) => {
    const s = new SpotLight(kelvin(2700), 0, 0, angle, 0.6, 2),
      sy = -(y + dy);
    s.position.set(x0 + d / 2, sy, z);
    s.target.position.set(x0 + d / 2, sy - Math.sign(dy) * 20_000, z + lean * 20_000);
    g.add(s, s.target);
    return s;
  };
  return { root: g, glow, up: spot(-h / 2 - 100, 0.5, 0), down: spot(h / 2 + 100, 0.6, 0.3) };
}

/** Where a downlight sits in the ceiling and its radius, where it looks (2D y down), and its cone's half-angle. */
interface Downlight {
  x: number;
  z: number;
  r: number;
  aim: { x: number; y: number; z: number };
  cone?: number;
}

/**
 * The round downlight in the ceiling (`DOWNLIGHT`), behind the sitter: a thin dark trim flush with the plaster, a warm lens in it. The spot it
 * stands for (2700 K) is wide and all soft edge, leaned a little toward the desk: a pool on the desk, the rug and the case's open side.
 */
export function downlight({ x, z, r, aim, cone = 0.8 }: Downlight = DOWNLIGHT): {
  root: Group;
  glow: MeshStandardMaterial;
  light: SpotLight;
} {
  const g = new Group(),
    ring = (h: number, rr: number, m: Material) =>
      g.add(place(post({ x, y: CEIL_Y + h, z, r: rr, h, sides: SEG.disc }, m), false));
  const glow = mat(OPAL, { roughness: 0.4, emissive: new Color(kelvin(2700)), emissiveIntensity: 0 });
  ring(70, r, mat(0x1d_1e_22, { metalness: 0.3, roughness: 0.5 }));
  ring(90, r * 0.86, glow);

  const light = new SpotLight(kelvin(2700), 0, 0, cone, 1, 2);
  light.position.set(x, -CEIL_Y - 200, z);
  light.target.position.set(aim.x, -aim.y, aim.z);
  g.add(light, light.target);
  return { root: g, glow, light };
}
