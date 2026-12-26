// The power supply in the showcase (showcase.ts).
import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as specsTypes from '@/features/board/sim/specs';
import { basementPlan } from '../basement3d';
import { psuUnit } from '../psu3d';
import { centred, withLayout } from './stand';

export function psuShowcase(spec: specsTypes.PsuSpec): threeTypes.Object3D {
  // (in a case whose bay is its own size: an SFX unit in an ATX bay wears an adapter plate). Laid on its far side as in a maker's photo: its
  // underside (the fan, or the vents) toward the viewer, the badge on top; the viewer never looks from below
  const lay = new Group();
  lay.rotation.x = -Math.PI / 2;
  lay.add(
    withLayout(
      () => psuUnit(basementPlan(), { visual: spec.visual, fan: spec.fan ?? true, watts: spec.watts }).root,
      spec.visual === 'psu-big' ? 3 : 0,
    ),
  );
  return centred(lay);
}
