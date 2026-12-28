// A device in its units of a rack (docs/render/rack.md): its place on the posts, and for a server the slides that carry it out.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { alike } from './alike';
import { setFar } from './farshape';
import { GEAR_UNITS } from './gearlist';
import type * as gearTypes from './gearlist';
import { holdBox, holdDevice } from './hold';
import { block, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { EARS, RACK, SERVER, UNIT, mm, unitY } from './plan';
import type * as planTypes from './plan';
import { Server } from './server';
import type * as serverfitTypes from './serverfit';

export interface Seat {
  gear: gearTypes.Gear;
  /** In the rack, at the device's ears: its lowest unit's foot, the posts' face. */
  root: Group;
  /** A server, and its slides' middle halves: they come out half its way. */
  served: { server: Server; mid: Group } | null;
  /** The unseen box that answers the pointer for it; out of the way while a server is open. */
  hold: threeTypes.Object3D;
}

/** The one box of a server answers the pointer while it is shut and no hand is on it (`Server.gripped`). */
export function holdsNow(seats: readonly Seat[]): void {
  for (const seat of seats) {
    const server = seat.served?.server;
    seat.hold.visible = !server || (server.at.lid === 0 && !server.gripped);
  }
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

/** What a device without rails takes of its units: how far it reaches behind the posts' face and out of it (mm). */
const DEEP: Readonly<Record<Exclude<gearTypes.GearKind, 'server'>, readonly [number, number]>> = {
  patch: [-60, 14],
  switch: [-240, 14],
  battery: [-376, 14],
  blank: [-5, 5],
};

/** The rack a device goes in, its materials, and what a server is built with (its cards; `server.ts`). */
interface Into {
  plan: planTypes.RackPlan;
  L: kitTypes.Looks;
  fit: serverfitTypes.ServerFit;
}

/** A server of the list on its slides, at its units, with its shapes from afar on it (`farShape`). */
function served(gear: gearTypes.Gear, { plan, L, fit }: Into): Seat {
  const chassis = gear.chassis ?? plan.chassis,
    server = new Server(L, chassis, fit),
    root = new Group();
  root.add(server.root);
  const mid = slides(root, plan.rail, L);
  setFar(alike(root));
  const hold = holdDevice(root, server.root);
  root.position.set(0, mm(unitY(gear.unit) + 0.8), mm(plan.rail));
  return { gear, root, hold, served: { server, mid } };
}

/** The place of a device of the list: a server is built here, all else is the gear's (`gear/gear.ts`) and has only the box that answers for it. */
export function stand(gear: gearTypes.Gear, into: Into): Seat {
  const { plan } = into;
  if (gear.kind === 'server') {
    return served(gear, into);
  }
  const root = new Group(),
    half = EARS.w / 2,
    hold = holdBox({ x: [-half, half], y: [0, GEAR_UNITS[gear.kind] * UNIT - 0.8], z: DEEP[gear.kind] });
  root.add(hold);
  root.position.set(0, mm(unitY(gear.unit) + 0.4), mm(plan.rail));
  return { gear, root, hold, served: null };
}
