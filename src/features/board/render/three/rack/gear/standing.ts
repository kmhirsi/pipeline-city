// The gear that never moves (docs/render/rack.md "The gear"): the patch panel, the cable bar, the power strips, the holders of the leads, each at its place.
import { Group } from 'three';
import { patchPanel } from '../patchpanel';
import { seatOf, uprightAt } from './layout';
import type * as layoutTypes from './layout';
import { mm } from './parts';
import type * as partsTypes from './parts';
import { ringBar } from './plates';
import { FLAT, UPRIGHT } from './sizes';
import { flatStrip, uprightStrip } from './strip';
import type * as stripTypes from './strip';
import { tidies } from './tidy';

export interface Standing {
  still: Group;
  strips: Partial<Record<stripTypes.StripName, stripTypes.PowerStrip>>;
}

export function standing(plan: layoutTypes.GearPlan, L: partsTypes.Looks): Standing {
  const still = new Group(),
    strips: Standing['strips'] = {},
    up = uprightAt(plan);
  /** A strip at its place, its face to the rear. */
  const stand = (s: stripTypes.PowerStrip, [x, y, z]: layoutTypes.V3): void => {
    s.root.rotation.y = Math.PI;
    s.root.position.set(mm(x), mm(y), mm(z));
    still.add(s.root);
    strips[s.shape.name] = s;
  };
  still.name = 'rack gear that stands';
  for (const g of plan.gear) {
    if (g.kind === 'strip') {
      stand(flatStrip(L), [0, seatOf(g), FLAT.z]);
    } else if (g.kind === 'panel' || g.kind === 'bar') {
      const plate = g.kind === 'bar' ? ringBar(L) : patchPanel(L);
      plate.position.set(0, mm(seatOf(g)), mm(plan.rack.rail));
      still.add(plate);
    }
  }
  if (up) {
    stand(uprightStrip('a', up.len, L), [UPRIGHT.x, up.y, UPRIGHT.z]);
    stand(uprightStrip('b', up.len, L), [-UPRIGHT.x, up.y, UPRIGHT.z]);
  }
  still.add(tidies(plan, L));
  return { still, strips };
}
