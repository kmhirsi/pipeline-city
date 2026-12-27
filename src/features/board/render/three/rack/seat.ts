// A device in its units of a rack (docs/render/rack.md): its place on the posts, and for a server the slides that carry it out.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { deviceOf } from './devices';
import type * as deviceTypes from './devices';
import { setFar } from './farshape';
import type * as gearTypes from './gearlist';
import { holdDevice } from './hold';
import { block, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { RACK, SERVER, mm, unitY } from './plan';
import type * as planTypes from './plan';
import { Server } from './server';

export interface Seat {
  gear: gearTypes.Gear;
  /** In the rack, at the device's ears: its lowest unit's foot, the posts' face. */
  root: Group;
  device: deviceTypes.Device;
  chassis: planTypes.Chassis;
  /** A server, and its slides' middle halves: they come out half its way. */
  server?: Server;
  mid?: Group;
  /** The unseen box that answers the pointer for it; out of the way while a server is open. */
  hold: threeTypes.Object3D;
}

/** A slide between the rack and a server on each side: the rack's half, in `g`, and the middle half, given back. */
function slides(g: Group, rail: number, L: kitTypes.Looks): Group {
  const y = SERVER.h / 2,
    half = SERVER.w / 2,
    outer = {
      x: [half + 5.4, RACK.w / 2 - RACK.sheet] as const,
      y: [y - 21, y + 21] as const,
      z: [RACK.sheet - rail, -3] as const,
    },
    middle = { x: [half + 2.6, half + 5.4] as const, y: [y - 18, y + 18] as const, z: [6 - rail, -10] as const },
    fixed = new Group(),
    mid = new Group();
  fixed.add(block(outer, L.satin), block(mirrored(outer), L.satin));
  mid.add(block(middle, L.bright), block(mirrored(middle), L.bright));
  mid.name = 'server slide';
  g.add(settled(fixed), settled(mid));
  return mid;
}

/** A server on its slides. */
function served(
  gear: gearTypes.Gear,
  plan: planTypes.RackPlan,
  L: kitTypes.Looks,
): Omit<Seat, 'root' | 'gear' | 'hold'> {
  const chassis = gear.chassis ?? plan.chassis,
    server = new Server(L, chassis),
    root = new Group();
  root.add(server.root);
  const mid = slides(root, plan.rail, L);
  return {
    device: {
      root,
      run: (t, on) => {
        server.run(t, on);
      },
    },
    chassis,
    server,
    mid,
  };
}

/** The device of the list, at its units. Its shapes from afar are on it (`farShape`). */
export function stand(gear: gearTypes.Gear, plan: planTypes.RackPlan, L: kitTypes.Looks): Seat {
  const made =
      gear.kind === 'server' ? served(gear, plan, L) : { device: deviceOf(gear.kind, L), chassis: plan.chassis },
    { root } = made.device;
  setFar(root);
  const hold = holdDevice(root, made.server?.root ?? root);
  root.position.set(0, mm(unitY(gear.unit) + (gear.kind === 'server' ? 0.8 : 0.4)), mm(plan.rail));
  return { ...made, gear, root, hold };
}
