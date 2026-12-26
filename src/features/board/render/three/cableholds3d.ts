// What holds the cables where they do not lie on something (docs/render/board.md "What holds a cable"): plain rounded blocks of one matt plastic at the places the
// runs name (`roomruns.ts`): clips on a wall, a slim raceway down the column, saddles under the desk's top.
import { Group } from 'three';
import { pvcMat } from '@/core/render/three/cordmats';
import { softBox } from '@/core/render/three/geometry';
import { mergeWithin } from '@/core/render/three/merge';
import { seeThrough } from '@/core/render/three/pick';
import type { Solid } from '@/core/render/three/rope';

/** The plastic: the mains cords' own (they draw with the plugs' boots). */
const TONE = 0x18_18_1b;

/** A block for each holder, all in one draw. None answers the pointer. */
export function holders(holds: readonly Solid[]): Group {
  const g = new Group(),
    plastic = pvcMat(TONE);
  g.name = 'cable holders';
  for (const { min, max } of holds) {
    const face = { x: min[0], y: -max[1], w: max[0] - min[0], h: max[1] - min[1] };
    g.add(softBox(face, min[2], max[2], plastic, 28));
  }
  mergeWithin(g);
  for (const o of g.children) {
    seeThrough(o);
  }
  return g;
}
