// How a part of the shelf hangs in the player's hand at a server (docs/render/rack.md "The hands"): turned as it will sit there, and where its way in starts, from the
// middle of its place, both in the server's frame.
import { Quaternion, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { getSpec } from '@/features/board/sim/specs';
import type * as specsTypes from '@/features/board/sim/specs';
import { motionFor } from '../buildmotion';
import { seatTurn } from '../drag/turns';
import { slotSpace } from './cardspot';
import { placeOf } from './fits';
import type * as handpartsTypes from './handparts';
import { CADDY, FAN, HEATSINK, PROCESSOR, SUPPLY_MOVE, moveAt } from './moves';
import { mm } from './plan';
import type * as planTypes from './plan';
import { riserSlots } from './serverplan';

type Row = handpartsTypes.Row;

export interface CarrySeat {
  off: threeTypes.Vector3;
  turn: threeTypes.Quaternion;
}

const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1);
const about = (axis: threeTypes.Vector3, turn: number): Quaternion => new Quaternion().setFromAxisAngle(axis, turn);
/** The PC's board space in the server's frame: laid flat, or as a slot of the riser has it. */
const spaceOf = (row: Row, k: number, plan: planTypes.Chassis): Quaternion => {
  const slot = row === 'card' ? riserSlots(plan)[k] : undefined;
  return slot ? slotSpace(slot, plan.d).quaternion : about(X, -Math.PI / 2);
};

/** Where the way in starts for what moves by the server's own movements (mm). */
const START: Readonly<Partial<Record<Row, readonly [number, number, number]>>> = {
  cpu: [0, moveAt(PROCESSOR, 1).rise, 0],
  heatsink: [0, moveAt(HEATSINK, 1).rise, 0],
  fan: [0, moveAt(FAN, 1).rise, 0],
  caddy: [0, 0, moveAt(CADDY, 1).way],
  psu: [0, 0, -moveAt(SUPPLY_MOVE, 1).way],
};

/**
 * The turn of what the shop shows as the server's frame has it: a server's own part. A supply's rear end is to the viewer; a PC's drive lies in the shop and
 * stands on its side in its caddy (`caddy.ts`). None: a part of the PC, which the PC's own turns are for (`seatTurn`).
 */
const OWN: Readonly<Partial<Record<Row, (spec: specsTypes.DeviceSpec) => Quaternion>>> = {
  cpu: () => new Quaternion(),
  heatsink: () => new Quaternion(),
  fan: () => new Quaternion(),
  psu: () => about(Y, Math.PI),
  caddy: ({ slot }) => (slot === 'drive-bay' ? new Quaternion() : about(Z, -Math.PI / 2)),
};

/** The part `id` for the slot `slot` of a server; null: the server has no such place, or there is no such part. */
export function carrySeat(id: string, slot: string, plan: planTypes.Chassis): CarrySeat | null {
  const place = placeOf(slot),
    spec = getSpec(id);
  if (!place || !spec) {
    return null;
  }
  const { row, k } = place,
    space = spaceOf(row, k, plan),
    start = START[row],
    [x, y, z] = motionFor(spec.kind).keys.at(-1)?.at ?? [0, 0, 0];
  return {
    off: start ? new Vector3(...start).multiplyScalar(mm(1)) : new Vector3(x, y, z).applyQuaternion(space),
    turn: OWN[row]?.(spec) ?? space.multiply(seatTurn(spec.kind, '', null)),
  };
}
