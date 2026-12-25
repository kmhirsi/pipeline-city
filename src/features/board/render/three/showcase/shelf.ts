// The power supply and the display in the showcase (showcase.ts).
import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as specsTypes from '@/features/board/sim/specs';
import { demoImage, Monitor } from '@/features/room/render/three/props3d';
import { DESK_Y, MONITOR, SCREEN } from '../../layout/layout';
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

/** A monitor with an OS at work on its screen: the text one, or the graphics one. */
export function displayShowcase(graphics: boolean): threeTypes.Object3D {
  const only = graphics ? 'graphics' : 'text',
    m = new Monitor(MONITOR, SCREEN, { deskY: DESK_Y, z0: 0, only });
  m.useLive(demoImage(only));
  m.set({ installed: true, powered: true, live: false, text: '' });
  return centred(m.root);
}
