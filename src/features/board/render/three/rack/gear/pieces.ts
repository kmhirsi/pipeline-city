// The models of a rack's gear, each at its place (docs/render/rack.md "The gear"): `RackGear` moves them and says what they show.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { RackBattery } from './battery';
import { CableArm } from './armmodel';
import { LoosePart } from './hands';
import { chassisOf, keyOf, seatOf } from './layout';
import type * as layoutTypes from './layout';
import { looks, mm } from './parts';
import { blankPanel } from './plates';
import { standing } from './standing';
import type * as standingTypes from './standing';
import { RackSwitch } from './switch';

/** A device that can move: its place, its model, and its lights, which are seen from afar too. */
interface Seat {
  group: Group;
  model: threeTypes.Object3D;
  lit: threeTypes.Object3D[];
}
export interface Pieces extends standingTypes.Standing {
  /** What moves, by its key (`keyOf`). */
  seats: Map<string, Seat>;
  switch: RackSwitch | null;
  battery: RackBattery | null;
  blanks: Map<number, LoosePart>;
  arms: CableArm[];
}

/** Every piece of the gear of this plan at its place; `arms`: the plain cable arms too. */
export function piecesOf(plan: layoutTypes.GearPlan, arms: boolean): Pieces {
  const L = looks(),
    { rail } = plan.rack,
    out: Pieces = {
      ...standing(plan, L),
      seats: new Map(),
      switch: null,
      battery: null,
      blanks: new Map(),
      arms: [],
    };
  const put = (g: layoutTypes.GearItem, model: threeTypes.Object3D, lit: threeTypes.Object3D[] = []): Group => {
    const group = new Group();
    group.position.set(0, mm(seatOf(g)), mm(rail));
    group.add(model);
    out.seats.set(keyOf(g), { group, model, lit });
    return group;
  };
  for (const g of plan.gear) {
    if (g.kind === 'switch') {
      const s = new RackSwitch(L, plan.ways.b ? { empty: [25, 26, 27] } : { empty: [25, 26, 27], copper: [24] });
      out.switch = s;
      put(g, s.root, [s.lamps.mesh]);
    } else if (g.kind === 'battery') {
      const s = new RackBattery(L);
      out.battery = s;
      put(g, s.root, [s.lamps.mesh, s.display.mesh]);
    } else if (g.kind === 'blank') {
      const part = new LoosePart(blankPanel(L), { move: 'blank', away: true });
      out.blanks.set(g.unit, part);
      put(g, part.part);
    } else if (g.kind === 'server' && arms) {
      const chassis = chassisOf(plan, g),
        arm = new CableArm(chassis, L);
      out.arms.push(arm);
      put(g, arm.root).position.z = mm(rail - chassis.d);
    }
  }
  return out;
}
