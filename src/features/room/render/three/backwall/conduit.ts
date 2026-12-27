// The rack's circuit: its outlet on the backing panel, and the steel conduit from the breaker panel along the back wall to it.
import { Group } from 'three';
import { SEG, rod } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { holders } from '@/features/board/render/three/cableholds3d';
import { addMains } from '@/features/board/render/three/studiowall/still';
import { platesPlan } from '@/features/board/render/three/studiowall/plan';
import { wallClip } from '@/features/board/render/three/roomruns';
import { BREAKERS, CONDUIT, OUTLET, PANEL, along } from './plan';

/** The conduit: down from the breaker panel, along the wall over the skirting, up to the outlet; its saddles; the outlet. */
export function conduit(): Group {
  const g = new Group(),
    steel = mat(0x4e_53_60, { metalness: 0.6, roughness: 0.42 }),
    { y, r, z } = CONDUIT,
    x0 = along(BREAKERS.x + BREAKERS.w / 2),
    x1 = along(OUTLET.x),
    // (it steps out over the backing panel's edge)
    edge = along(PANEL.x) + 500,
    out = z + PANEL.d,
    way = [
      [x0, -(BREAKERS.y + BREAKERS.h - 100), z],
      [x0, -y, z],
      [edge, -y, z],
      [edge - 420, -y, out],
      [x1, -y, out],
      [x1, -OUTLET.y - 700, out],
    ] as const;
  for (const [k, a] of way.slice(0, -1).entries()) {
    const b = way[k + 1];
    if (b) {
      g.add(rod({ a: [...a], b: [...b], r, sides: SEG.part }, steel));
    }
  }
  const clips = [
    ...[-8000, -14_000].map((h) => wallClip([x0, h, z], { r })),
    ...[0.15, 0.4, 0.65, 0.9].map((t) => wallClip([x0 + (edge - x0) * t, -y, z], { r, level: true })),
  ];
  g.add(holders(clips));
  addMains(g, platesPlan({ isp: [0, 0], mains: [x1, -OUTLET.y], z: PANEL.d }));
  return g;
}
