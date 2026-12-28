// A key in the player's hand: it leaves its place on the heap (or its letter), follows the pointer (`world/keygrip.ts` says where), and goes from there
// into the port (`carry.ts`) or back to its place.
import type { Vector3 } from 'three';
import { contact } from '@/app/audio/contacts';
import { seeThrough } from '@/core/render/three/pick';
import { freeKey } from '../usbkey/model';
import { takeOut } from './flight';
import { deskPlace, keyOf, leaves, redraw } from './heapkeys';
import { homeWay } from './keyway';
import { portQ } from './portkey';
import type { Carry, CurvePath, DeskPlace, Group, Quaternion, RoomParts } from './types';

/**
 * The key in the hand. `goal`: where the pointer wants it; `lined`: it is over the port, so it turns as the port takes it. `home`: let go, on its way
 * back (null: it is held, or waits for the game to take it, `waits` seconds so far).
 */
export interface KeyInHand {
  id: number;
  key: Group;
  lies: Quaternion;
  goal: Vector3;
  lined: boolean;
  waits: number | null;
  home: { way: CurvePath<Vector3>; t: number; q: Quaternion } | null;
}

/** How fast the key follows the pointer and turns (per second), the seconds it waits for the game, and the seconds of its way back. */
const FOLLOW = 26,
  TURN = 12,
  WAIT_S = 1,
  HOME_S = 0.35;

/** Take key `id` off the heap, or out of the letter that brings it. False: it is not there to take. */
export function takeKey(room: RoomParts, id: number): boolean {
  const k = room.held.tray.find((x) => x.id === id);
  if (!k || !room.heap || room.hand || room.carries.some((c) => c.id === id)) {
    return false;
  }
  const letter = room.flights.find((f) => f.id === id && !f.out && !f.taken),
    { end, q } = deskPlace(room, room.heap, id),
    key = seeThrough(keyOf(room.heap, k.id));
  key.traverse(seeThrough);
  key.position.set(end.at.x, end.at.y, end.at.z);
  key.quaternion.copy(q);
  if (letter) {
    key.position.copy(letter.key.position);
    key.quaternion.copy(letter.key.quaternion);
    takeOut(letter);
  }
  leaves(room, id);
  room.keys.add(key);
  contact({ what: 'key', at: 'take' });
  room.hand = { id, key, lies: q, goal: key.position.clone(), lined: false, waits: null, home: null };
  redraw(room);
  return true;
}

/** The pointer holds the key at `at`; `lined`: over the port. */
export function moveKey(room: RoomParts, at: Vector3, lined: boolean): void {
  if (room.hand && !room.hand.home) {
    room.hand.goal.copy(at);
    room.hand.lined = lined;
  }
}

/** The way back to its place on the heap. */
function goHome(room: RoomParts, h: KeyInHand): void {
  if (room.heap) {
    const { end } = deskPlace(room, room.heap, h.id);
    h.home = { way: homeWay(h.key.position, end), t: 0, q: h.key.quaternion.clone() };
  }
}

/** A key called back on its way in, and now where the hand had let it go: it goes on to its place on the heap. False: it needs no such way. */
export function sendHome(room: RoomParts, c: Carry): boolean {
  if (!c.near || c.to > 0 || c.left !== null || room.hand || !room.heap) {
    return false;
  }
  const { q } = deskPlace(room, room.heap, c.id),
    goal = c.key.position.clone();
  room.hand = { id: c.id, key: c.key, lies: q, goal, lined: false, waits: null, home: null };
  goHome(room, room.hand);
  return true;
}

/** The hand opens: the key `plugs` in (it stays where it is until the game has taken it), or goes back. */
export function letGoKey(room: RoomParts, plugs: boolean): void {
  const h = room.hand;
  if (!h) {
    return;
  }
  if (plugs) {
    h.waits = 0;
  } else {
    goHome(room, h);
  }
}

/** The key in the hand is over: off the room, and freed. */
function dropHand(room: RoomParts): void {
  const h = room.hand;
  room.hand = null;
  if (h) {
    room.heap?.landed.set(h.id, { p: h.key.position.clone(), q: h.key.quaternion.clone() });
    freeKey(h.key, false);
  }
}

/** Key `id` where the hand has it, as the start of its way into the port; the hand is empty then. Null: it is not in the hand. */
export function fromHand(room: RoomParts, id: number): DeskPlace | null {
  const h = room.hand;
  if (h?.id !== id) {
    return null;
  }
  const { x, y, z } = h.key.position,
    place: DeskPlace = {
      end: { at: { x, y, z }, from: { x: 0, y: 0, z: 0 } },
      q: h.key.quaternion.clone(),
      fade: false,
      near: true,
    };
  dropHand(room);
  return place;
}

/** `turn`: that of the PC whose port it goes into. */
function follow(h: KeyInHand, dt: number, turn: number): void {
  h.key.position.lerp(h.goal, 1 - Math.exp(-FOLLOW * dt));
  h.key.quaternion.slerp(h.lined ? portQ(turn) : h.lies, 1 - Math.exp(-TURN * dt));
}

/** A step of `dt` seconds. True once the key lies on the heap again (or its client took it back). */
export function stepHand(room: RoomParts, dt: number): boolean {
  const h = room.hand;
  if (!h) {
    return false;
  }
  if (room.held.tray.every((k) => k.id !== h.id)) {
    dropHand(room);
    return true;
  }
  if (h.home) {
    const { way, q } = h.home;
    h.home.t += dt;
    const u = Math.min(1, h.home.t / HOME_S),
      s = u * u * (3 - 2 * u);
    h.key.position.copy(way.getPoint(s) ?? h.key.position);
    h.key.quaternion.copy(q).slerp(h.lies, s);
    if (u === 1) {
      contact({ what: 'key', at: 'lie' });
      dropHand(room);
    }
    return u === 1;
  }
  follow(h, dt, room.port.turn);
  if (h.waits !== null) {
    h.waits += dt;
    if (h.waits > WAIT_S) {
      goHome(room, h);
    }
  }
  return false;
}
