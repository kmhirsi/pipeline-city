// How a shelf part in the player's hand (`carried.ts`) hangs: turned as it will sit in its socket, and where its way in starts.
import { Euler, Quaternion, Vector3 } from 'three';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import type { Snapshot } from '@/worker/protocol';
import { must } from '@/core/render/must';
import { CASE_BD } from '../../layout/layout';
import { motionFor } from '../buildmotion';
import { motionOf } from '../partmotion';
import { slotRects } from '../slots3d';

const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  about = (axis: Vector3, quarters: number): Quaternion =>
    new Quaternion().setFromAxisAngle(axis, (quarters * Math.PI) / 2);

/** What undoes the shop's stand (`showcase/stand.ts` `upright`): the board's own directions again. */
const FLAT = about(X, 1);

/** The parts carried as a model, and the turn from the shop's stand to the seat. The rest (a case, a board, an OS, a router) are carried by their label. */
const TURNS = new Map<string, Quaternion>([
  // (the shop brings a stick's length along x, and shows a network card's north face)
  ['ram', about(X, 1).multiply(about(Y, -1))],
  ['nic', about(X, 1).multiply(about(Y, -2))],
  ...['gpu', 'npu', 'cpu', 'tpm', 'helper', 'cooler', 'vrm-sink', 'ram-sink', 'psu', 'storage'].map(
    (k) => [k, FLAT] as const,
  ),
  ...['fan', 'radiator'].map((k) => [k, new Quaternion()] as const),
]);
export const CARRIED_KINDS: ReadonlySet<string> = new Set(TURNS.keys());

const rectOf = (slot: string, s: Snapshot | null) => (s ? slotRects(s).get(slot) : undefined);

/** A fan is built round z: on a wall seen edge on it turns to face along the wall's way out. */
function fanTurn(slot: string, s: Snapshot | null): Quaternion {
  const r = rectOf(slot, s);
  if (!r || Math.min(r.w, r.h) > Math.max(r.w, r.h) * 0.6) {
    return new Quaternion();
  }
  return r.w < r.h ? about(Y, 1) : about(X, 1);
}

/** The shop model's turn as it will sit in `slot`; the caller's own to change. */
export function seatTurn(kind: string, slot: string, s: Snapshot | null): Quaternion {
  if (kind === 'fan') {
    return fanTurn(slot, s);
  }
  // (a SATA drive lies in the shop as in its bay)
  return kind === 'storage' && slot.startsWith('sata') ? new Quaternion() : (TURNS.get(kind) ?? FLAT).clone();
}

/** How a carried part leans while it is over no socket: its face shows (a stick or a card on edge is a line from the front). */
export const LEAN = new Quaternion().setFromEuler(new Euler(0.4, 0.7, 0));

/** Where a part's way in starts: its socket's middle (else the board's), and the far end of its motion from there. */
export function startPoint(kind: string, slot: string, s: Snapshot | null): Vector3 {
  const r = rectOf(slot, s) ?? CASE_BD,
    [x, y, z] = must(motionFor(motionOf(kind, slot)).keys.at(-1), 'last keyframe').at;
  return new Vector3(r.x + r.w / 2 + x, -(r.y + r.h / 2) + y, BOARD_Z + z);
}
