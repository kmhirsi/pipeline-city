/* oxlint-disable import/max-dependencies -- the die view's drawing on a block of silicon */
// A processor's die in 3D (docs/render/board.md "CPU"): a block of silicon whose top wears the die view's floorplan with every name, in its own frame drawn at
// `CPU_S`. The PC's processor has one (cpu3d.ts), and each of a server's two (`rack/cpudie.ts`).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { Container, Graphics } from 'pixi.js';
import { box } from '@/core/render/ink';
import type { Theme } from '@/core/render/theme';
import { FINISH } from '@/core/render/three/artlod';
import type * as artlodTypes from '@/core/render/three/artlod';
import { softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { dieFar, dieNear, planOf } from '@/features/cpu/render/die/dieart';
import type { CpuSpec } from '@/features/board/sim/specs';
import { CPU_S, DIE, DIE_PLAN } from '../layout/layout';
import { LV_DIE } from './artset3d';
import type * as artset3dTypes from './artset3d';
import type * as bakeTypes from './bake';

/** How far over the die's face its live layer lies, in the die's own frame (`Chips3D.face`). */
export const LIVE_Z = 3 / CPU_S;

/** The floorplan of a processor's die, to bake. */
export const dieArt = (art: artset3dTypes.ArtSet, T: Theme, spec: CpuSpec): bakeTypes.ArtBaker =>
  art.baker(() => {
    const c = new Container(),
      gg = new Graphics(),
      plan = planOf(spec);
    box(gg, DIE_PLAN.x, DIE_PLAN.y, DIE_PLAN.w, DIE_PLAN.h, 14, { fill: T.die });
    dieFar(gg, T, plan);
    c.addChild(gg, dieNear(T, plan).root);
    return c;
  });

/** The block of silicon from `z0` to `z1` in `g`, its middle on `g`'s, its top in the drawing of `bake`: gives that face. */
export function silicon(
  g: threeTypes.Object3D,
  { art, bake }: { art: artset3dTypes.ArtSet; bake: artlodTypes.Bake },
  [z0, z1]: readonly [number, number],
): artlodTypes.ArtSurface {
  g.add(softBox(DIE, z0, z1, mat(0x1d_1e_22, { metalness: 0.35, roughness: 0.3 }), 2));
  const frame = new Group();
  frame.position.z = z1;
  frame.scale.setScalar(CPU_S);
  g.add(frame);
  return art.surface(frame, bake, DIE_PLAN, 1 / CPU_S, LV_DIE, FINISH.die);
}
