// Where the words and the plates of the overlays stand at a rack (docs/render/rack.md "The overlays"). In mm in the rack's frame, and in the server's own frame for the
// parts of an open one. Pure: numbers only.
import { chassisOf, oneOf, seatOf } from '../gear/layout';
import type * as layoutTypes from '../gear/layout';
import { UPRIGHT } from '../gear/sizes';
import { DEPTHS, EARS, RACK, SERVER, SUPPLY, UNIT, rackHeight, unitY } from '../plan';
import type * as planTypes from '../plan';
import { SUPPLY_Y } from '../ports';
import { CPUS, DIMMS, SINK, boardX, riserSlots, supplyFront } from '../serverplan';
import type { At, PartAt } from './words';

type V3 = layoutTypes.V3;

/** Off the rack's side, and over its top (mm). */
const BESIDE = 26,
  OVER = 70;
/** How deep what is no server reaches behind the posts' face. */
const DEEP = 240;

/** Where a word may hang: at the east or the west side of what it is about, at its front and at its rear; or over it. */
export type Hang = { kind: 'side'; y: number; x: number; front: number; rear: number } | { kind: 'over'; at: V3 };

/** The place of the word of a device; null: it does not stand in this rack. */
export function hangOf(plan: layoutTypes.GearPlan, at: At): Hang | null {
  const { rail, units, d } = plan.rack,
    side = (y: number, rear = rail - DEEP): Hang => ({
      kind: 'side',
      y,
      x: RACK.w / 2 + BESIDE,
      front: rail + EARS.t,
      rear,
    });
  if (at === 'rack') {
    return { kind: 'over', at: [0, rackHeight(units) + OVER, d / 2] };
  } else if (at === 'strip a' || at === 'strip b') {
    const flat = oneOf(plan, 'strip');
    if (flat) {
      return side(seatOf(flat) + UNIT / 2, 0);
    }
    const k = at === 'strip a' ? 'a' : 'b';
    return { kind: 'over', at: [UPRIGHT.x[k], UPRIGHT.foot + UPRIGHT.len + (k === 'a' ? 30 : 90), UPRIGHT.z] };
  } else if (at === 'switch' || at === 'battery') {
    const g = oneOf(plan, at);
    return g && side(unitY(g.unit) + (at === 'battery' ? UNIT : UNIT / 2), at === 'battery' ? rail - 376 : undefined);
  }
  const g = plan.gear.find((x) => x.kind === 'server' && x.unit === at);
  return g ? side(unitY(at) + UNIT, rail - chassisOf(plan, g).d) : null;
}

/** A plate of light on the front or on the rear of a server: its middle and half its size. */
export interface Face {
  at: V3;
  half: readonly [x: number, y: number];
}
/** Off the face, clear of the caddies' levers and of the plugs (mm). */
const CLEAR = { front: 14, rear: 4 } as const;
export function facesOf(plan: layoutTypes.GearPlan, unit: number): { front: Face; rear: Face } | null {
  const g = plan.gear.find((x) => x.kind === 'server' && x.unit === unit);
  if (!g) {
    return null;
  }
  const { rail } = plan.rack,
    y = unitY(unit) + UNIT,
    half = [SERVER.w / 2 - 4, SERVER.h / 2 - 3] as const;
  return {
    front: { at: [0, y, rail + EARS.t + CLEAR.front], half },
    rear: { at: [0, y, rail - chassisOf(plan, g).d - CLEAR.rear], half },
  };
}
/** The plate on the switch's or on the battery supply's front. */
export function gearFace(plan: layoutTypes.GearPlan, kind: 'switch' | 'battery'): Face | null {
  const g = oneOf(plan, kind),
    n = kind === 'battery' ? 2 : 1;
  return (
    g && {
      at: [0, unitY(g.unit) + (n * UNIT) / 2, plan.rack.rail + EARS.t + CLEAR.front],
      half: [SERVER.w / 2 - 4, (n * UNIT) / 2 - 3],
    }
  );
}

const CPU_Z = DEPTHS.board - 244 + SINK.y;
/** The place of a part of an open server, `chassis` deep, in the server's frame. */
export function partAt(at: PartAt, chassis: Pick<planTypes.Chassis, 'd'>): V3 {
  const { d } = chassis,
    [row = '', n = '0'] = at.split(' '),
    k = Number(n);
  switch (row) {
    case 'cpu': {
      return [boardX(CPUS[k] ?? 0), SINK.h + 12, CPU_Z];
    }
    case 'ram': {
      return [boardX(DIMMS[4 * k] ?? 0), 44, CPU_Z + 46];
    }
    case 'card': {
      const slot = riserSlots(chassis)[k];
      return [(slot?.x ?? 0) + 60 * (slot?.dir ?? 1), (slot?.y ?? 40) + 16, -d + 80];
    }
    case 'supply': {
      return [SUPPLY.x + SUPPLY.w / 2, SUPPLY_Y[k === 0 ? 0 : 1] + SUPPLY.h / 2, supplyFront(d) - 20 - 90 * k];
    }
    case 'fans': {
      return [0, SERVER.h, DEPTHS.fans];
    }
    case 'drives': {
      return [-70, SERVER.h, -50];
    }
    case 'in': {
      return [-SERVER.w / 2 + 40, SERVER.h / 2, 60];
    }
    default: {
      return [40, SERVER.h / 2, -d - 60];
    }
  }
}
