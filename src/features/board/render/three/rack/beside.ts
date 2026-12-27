// What hangs beside the rear posts of a rack that stands free (docs/render/rack.md): the brackets of its two upright power strips on one side, and on the other
// the duct its network cables go down in, with fingers between which a cable leaves at any unit.
import { Group } from 'three';
import { block } from './kit';
import type * as kitTypes from './kit';
import { BESIDE, RACK, UNIT } from './plan';

/** The duct's sheet, its fingers' height, and how deep they are cut into its side. */
const SHEET = 2.4,
  FINGER = { h: 26, deep: 44 };

/** The duct: its back to the front of the rack, its two sides cut into fingers at each unit, a cover on its rear. Open at its top. */
function duct(g: Group, L: kitTypes.Looks): void {
  const { x, y, z } = BESIDE.duct,
    zs = [z[0] + SHEET, z[1] - SHEET] as const;
  g.add(
    block({ x, y, z: [z[1] - SHEET, z[1]] }, L.plastic),
    block({ x: [x[0] + 1, x[1] - 1], y: [y[0], y[1] - 60], z: [z[0], zs[0]] }, L.plastic, 1),
  );
  for (const side of [[x[0], x[0] + SHEET] as const, [x[1] - SHEET, x[1]] as const]) {
    g.add(block({ x: side, y, z: [zs[0] + FINGER.deep, zs[1]] }, L.plastic));
    for (let at = y[0] + 9; at + FINGER.h < y[1]; at += UNIT) {
      g.add(block({ x: side, y: [at, at + FINGER.h], z: [zs[0], zs[0] + FINGER.deep] }, L.plastic));
    }
  }
}

/** A sheet arm from the rear post out behind the two strips, at three heights; one on the duct's side too. */
function arms(g: Group, L: kitTypes.Looks): void {
  const { strips, duct: d } = BESIDE,
    post = RACK.w / 2;
  for (const t of [0.06, 0.5, 0.94]) {
    const y = strips.y + strips.len * t;
    g.add(
      block({ x: [strips.b - 25, -post], y: [y - 14, y + 14], z: [strips.z + 45, strips.z + 47.5] }, L.coat),
      block({ x: [post, d.x[1]], y: [y - 14, y + 14], z: [d.z[1], d.z[1] + 2.5] }, L.coat),
    );
  }
}

export function beside(L: kitTypes.Looks): Group {
  const g = new Group();
  g.name = 'beside the posts';
  duct(g, L);
  arms(g, L);
  return g;
}
