// The models of what stands in a rack, by kind (docs/render/rack.md). A device's frame: x across from the rack's middle, y up from its lowest unit's foot, z
// out of the posts' face (its ears stand at 0).
import { Group } from 'three';
import { earPlate } from './ears';
import { block, settled } from './kit';
import type * as kitTypes from './kit';
import { GEAR_UNITS } from './gearlist';
import type * as gearTypes from './gearlist';
import { patchPanel } from './patchpanel';
import { UNIT } from './plan';

/** A device in the rack. `run`: its lights and its fans at the time `t` (seconds). `rotors`: what turns. */
export interface Device {
  root: Group;
  run?: (t: number, on: boolean) => void;
  rotors?: readonly Group[];
}

/** A blank plate over `units` units: it closes the front, so the air goes through the servers. */
function plate(units: number, L: kitTypes.Looks): Group {
  const g = new Group();
  g.name = 'blank plate';
  earPlate(g, units * UNIT - 0.8, L);
  return settled(g);
}

/** A device with no model yet: a plate, and a plain steel body behind it. */
function plainBox(kind: gearTypes.GearKind, L: kitTypes.Looks): Group {
  const g = new Group(),
    h = GEAR_UNITS[kind] * UNIT - 0.8;
  g.name = `${kind} body`;
  earPlate(g, h, L);
  g.add(block({ x: [-219, 219], y: [0.4, h], z: [-300, 0] }, L.steel, 0.8));
  return settled(g);
}

type Maker = (L: kitTypes.Looks) => Device;
/** The makers of all but the servers (`Rack` builds those: they come out on their rails). */
const MAKERS: Readonly<Record<Exclude<gearTypes.GearKind, 'server'>, Maker>> = {
  patch: (L) => ({ root: patchPanel(L) }),
  blank: (L) => ({ root: plate(1, L) }),
  switch: (L) => ({ root: plainBox('switch', L) }),
  battery: (L) => ({ root: plainBox('battery', L) }),
};

export const deviceOf = (kind: keyof typeof MAKERS, L: kitTypes.Looks): Device => MAKERS[kind](L);
