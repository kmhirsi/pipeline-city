/* oxlint-disable import/max-dependencies -- an anchor is any thing of the world, each kind in its own module */
// The world's objects by id and their screen rectangles (board3d.ts): the same contract as the 2D renderer's (`anchorOf` in board.ts) for the
// tutorial and the cards: an alias or a slot's device, a cable's plug and the socket that takes it, the part of the screen the HUD leaves free.
import { Box3, Vector3 } from 'three';
import { viewInset } from '@/app/hover';
import { pcOf } from '@/app/pcId';
import { snapshot } from '@/app/store';
import { Finds } from '@/core/render/three/found';
import { findById } from '@/core/render/three/pick';
import { HOME } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { landingOf } from '@/features/room/render/three/room3d/heapkeys';
import type { Anchor } from '../../board';
import { boxAt, otherCaseBox, seatBox } from '../seatbox';
import { ALIAS, MIN_TARGET_PX } from './consts';
import { stillOf } from './pcs';
import { rackBox } from './rackids';
import { standsOf } from './rackstand';
import { namedMachine, serverInView } from './serverview';
import type { Core } from './world';
import type { Object3D } from './types';

type Stand = standTypes.Stand;

/** A client point in the canvas's normalised device coordinates. */
export const ndc = ({ stage }: Core, e: { clientX: number; clientY: number }): { nx: number; ny: number } => {
  const r = stage.canvas.getBoundingClientRect();
  return { nx: ((e.clientX - r.left) / r.width) * 2 - 1, ny: -(((e.clientY - r.top) / r.height) * 2 - 1) };
};
export const roots = ({ held }: Core): Object3D[] => {
  const out: Object3D[] = [];
  if (held.room) {
    out.push(held.room.root);
  }
  if (held.machine) {
    out.push(held.machine.root);
  }
  out.push(...standsOf(held.racks).map(({ rack }) => rack.root));
  if (held.aircon.unit) {
    out.push(held.aircon.unit.root);
  }
  return out;
};
const finds = new Finds();
export const objOf = (c: Core, id: string): Object3D | null => {
  // (while a server is in view, an id of the snapshot is none of the PC's)
  const aside = namedMachine(c.held) ? null : c.held.machine?.root;
  return finds.find(
    roots(c).filter((r) => r !== aside),
    id,
    performance.now(),
  );
};
/** The scene id an id stands for: an alias, or the device that fills a slot (the 2D scene answers to both). */
export const real = (c: Core, id: string): string => {
  if (id.startsWith('seat.') && serverInView()) {
    return `cable.${id.slice(5)}`; // (a server's plug hangs beside its jack)
  }
  const a = ALIAS[id]?.find((x) => objOf(c, x));
  if (a !== undefined) {
    return a;
  }
  if (!objOf(c, id)) {
    const d = snapshot.peek()?.devices.find((x) => x.slot === id);
    if (d && objOf(c, d.id)) {
      return d.id;
    }
  }
  return id;
};
/** The frame that a thing of the room is looked at in: its machine's, when that one is turned (the front of its parts is the case's), else the room's. */
export function frameOf(c: Core, id: string): Readonly<Stand> {
  const { machine } = c.held,
    kind = id.startsWith('seat.') ? `cable.${id.slice(5)}` : real(c, id);
  return machine && machine.spot.at.turn !== 0 && namedMachine(c.held) && findById(machine.root, kind)
    ? machine.spot.at
    : HOME;
}
const plugOf = (o: Object3D): Object3D => {
  let p: Object3D | null = null;
  o.traverse((c) => {
    if (!p && Boolean(c.userData['plug'])) {
      p = c;
    }
  });
  return p ?? o;
};
/** The router's empty place on its shelf, while no router stands there (the router that will stand is far taller, by its aerials). */
const emptyShelf = (id: string, room: Core['held']['room']): Box3 | null =>
  id === 'router' && room?.routerSpot.visible === true ? new Box3().setFromObject(room.routerSpot) : null;
/** The case of the PC in focus, while a server is in view: a PC to go to, as the one beside it. */
const focusedCaseBox = ({ held }: Core, id: string): Box3 | null =>
  held.machine && !namedMachine(held) ? otherCaseBox(id, { id: held.focus, m: held.machine }) : null;
/** The world boxes an id stands for: an object's; a cable's plug, then (loose) the socket that takes it; for `seat.<cable>` that socket alone. */
export const boxesOf = (c: Core, id: string): Box3[] => {
  const whole =
    otherCaseBox(id, stillOf(c.held, pcOf(id))) ??
    focusedCaseBox(c, id) ??
    seatBox(id, namedMachine(c.held)) ??
    emptyShelf(id, c.held.room) ??
    rackBox(c, id);
  if (whole) {
    return [whole];
  }
  const o = objOf(c, real(c, id));
  if (!o) {
    return [];
  }
  if (!id.startsWith('cable.')) {
    return [new Box3().setFromObject(o)];
  }
  const kind = id.slice(6),
    out = [new Box3().setFromObject(plugOf(o))],
    socket = seatBox(`seat.${kind}`, c.held.machine),
    seated = snapshot.peek()?.cables.find((x) => x.id === kind)?.connected === true;
  if (socket && c.held.machine?.rig(kind)?.canSeat === true && !seated) {
    out.push(socket);
  }
  return out;
};
/** The boxes of the id, but a key that its letter still brings counts where it comes to lie: framed in the air it would land under the HUD, and the guide's lead would point at a letter that moves, or that does not show yet. */
export const restBoxesOf = (c: Core, id: string): Box3[] => {
  const { room } = c.held,
    at = room && id.startsWith('key:') ? landingOf(room, Number(id.slice(4))) : null;
  return at ? [boxAt([at.x, at.y, at.z])] : boxesOf(c, id);
};
/** The part of the canvas the HUD leaves free, in client px. */
export const freeRect = ({ stage }: Core): { x: number; y: number; w: number; h: number } => {
  const i = viewInset.peek(),
    r = stage.canvas.getBoundingClientRect();
  return {
    x: r.left + i.left,
    y: r.top + i.top,
    w: Math.max(50, r.width - i.left - i.right),
    h: Math.max(50, r.height - i.top - i.bottom),
  };
};
/** A world box as a client rectangle; null behind the eye. `visible`: it meets the part of the screen the HUD leaves free. */
export const screenBox = (c: Core, b: Box3): Anchor | null => {
  if (b.isEmpty()) {
    return null;
  }
  const r = c.stage.canvas.getBoundingClientRect(),
    f = freeRect(c),
    p = new Vector3();
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const x of [b.min.x, b.max.x]) {
    for (const y of [b.min.y, b.max.y]) {
      for (const z of [b.min.z, b.max.z]) {
        p.set(x, y, z).project(c.stage.camera);
        if (p.z >= 1) {
          return null;
        }
        const px = r.left + ((p.x + 1) / 2) * r.width,
          py = r.top + ((1 - p.y) / 2) * r.height;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
      }
    }
  }
  // (a target too small to hit counts as not seen: the tutorial then flies in to it)
  return {
    x: x0,
    y: y0,
    w: x1 - x0,
    h: y1 - y0,
    visible: x0 < f.x + f.w && x1 > f.x && y0 < f.y + f.h && y1 > f.y && Math.max(x1 - x0, y1 - y0) >= MIN_TARGET_PX,
  };
};
/** Is it at the side of the server in view that the eye does not see? */
const atOtherSide = ({ held, stage }: Core, id: string): boolean =>
  held.racks.hands?.isAway(
    snapshot.peek()?.devices.find((d) => d.id === id)?.slot ?? id.replace(/^seat\./u, 'cable.'),
    stage.camera.position,
  ) === true;
export const anchorsOf = (c: Core, id: string): Anchor[] => {
  const away = atOtherSide(c, id);
  return restBoxesOf(c, id).flatMap((b) => {
    const a = screenBox(c, b);
    return a ? [{ ...a, visible: a.visible && !away }] : [];
  });
};
