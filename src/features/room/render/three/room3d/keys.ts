// The client keys in the room: the heap on the desk (`heap.ts`), one key a waiting job, each on a place of its own; a new key's letter that
// brings it onto the heap, and a finished key's letter that takes it back out of the USB port (`flight.ts`); a key carried from its place to the
// port, or back to its place when it is pulled out unserved (`carry.ts`).
import { contact } from '@/app/audio/contacts';
import { dropCarry, fadeCarry, lyingFade, makeCarry, stepCarry } from './carry';
import { dropFlight, makeFlight, stageAt, stepFlight, takeOut } from './flight';
import { settleHeap } from './heap';
import { deskPlace, keyOf, learnLooks, leaves, placeKeys, redraw } from './heapkeys';
import { fromHand, sendHome, stepHand } from './keyhand';
import { portEnd, portQ } from './portkey';
import type { Group, KeyHeap, KeySnap, RoomParts, Stand } from './types';

/** A key in the port as the room remembers it. */
interface Held {
  id: number;
}

/** The queue and the port as a snapshot has them. */
interface Queue {
  tray: readonly KeySnap[];
  plugged: Held | null;
}

/** The game's usual speed (`DEFAULT_SPEED`, `app/store.ts`): the keys move in real time up to it, and at most `FASTEST` times that in a faster game. */
const USUAL = 4,
  FASTEST = 3;

/** The key goes into the port: from its place, out of its letter while that still brings it, or it turns round on its way back. */
function carryIn(room: RoomParts, h: KeyHeap, { id }: Held): void {
  const back = room.carries.find((c) => c.id === id);
  if (back) {
    back.to = 1;
    return;
  }
  if (room.known?.has(id) !== true) {
    return; // (a loaded game: the key is in the port)
  }
  const letter = room.flights.find((f) => f.id === id && !f.out && !f.taken);
  let at = fromHand(room, id) ?? deskPlace(room, h, id);
  if (letter) {
    const { x, y, z } = letter.key.position;
    at = { end: { at: { x, y, z }, from: { x: 0, y: 700, z: 0 } }, q: letter.key.quaternion, fade: false };
    takeOut(letter);
  }
  leaves(room, id);
  room.carries.push(makeCarry(room.keys, { id, key: keyOf(h, id), port: portEnd(room.port), to: 1 }, at));
}

/** The key left the port unserved: back to its place, or it turns round on its way in. */
function carryBack(room: RoomParts, h: KeyHeap, { id }: Held): void {
  const c = room.carries.find((x) => x.id === id);
  if (c) {
    c.to = -1;
    return;
  }
  const who = { id, key: keyOf(h, id), port: portEnd(room.port) };
  room.carries.push(makeCarry(room.keys, { ...who, to: -1 }, deskPlace(room, h, id)));
}

/** The letters a change of the queue starts: one for each new key (onto its place), one for a key that left the port and the queue (back out). */
function startFlights(room: RoomParts, h: KeyHeap, { tray, gone }: { tray: Queue['tray']; gone: Held | null }): void {
  const stage = stageAt(h.top, false);
  for (const k of tray) {
    if (room.known?.has(k.id) === false && k.id !== gone?.id && (room.slotOf.get(k.id) ?? -1) >= 0) {
      const { end, q } = deskPlace(room, h, k.id);
      room.flights.push(makeFlight(room.keys, { id: k.id, key: keyOf(h, k.id), end, q }, { stage, out: false }));
    }
  }
  if (gone && tray.every((k) => k.id !== gone.id)) {
    room.flights.push(
      makeFlight(
        room.keys,
        { id: gone.id, key: keyOf(h, gone.id), end: portEnd(room.port), q: portQ(room.port.turn) },
        { stage: stageAt(h.top, true), out: true },
      ),
    );
  }
}

/**
 * The keys that are gone (another game, a declined key, a client who takes a late one back): their letters go, and a carried one fades out. A key
 * on its way in stays while its letter out waits for it.
 */
function dropStale(room: RoomParts, { tray, plugged }: Queue, gone: Held | null): void {
  const ids = new Set([plugged?.id, gone?.id, ...tray.map((k) => k.id)]),
    leaving = new Set(room.flights.filter((f) => f.out).map((f) => f.id)),
    letters = room.flights.filter((f) => !f.out && !f.taken && !ids.has(f.id)),
    carries = room.carries.filter((c) => !ids.has(c.id) && !leaving.has(c.id));
  for (const f of letters) {
    dropFlight(f);
  }
  for (const c of carries) {
    fadeCarry(c);
  }
  room.flights = room.flights.filter((f) => !letters.includes(f));
  fadeLying(room, ids, new Set([...letters, ...carries].map((x) => x.id)));
}

/** The keys that leave the queue where they lie (declined, or late), or out of the hand: each fades there. `ids`: the ones that stay; `seen`: the ones that fade already. */
function fadeLying(room: RoomParts, ids: ReadonlySet<number | undefined>, seen: ReadonlySet<number>): void {
  const h = room.heap;
  for (const k of room.held.tray) {
    if (h && !ids.has(k.id) && !seen.has(k.id) && (room.slotOf.get(k.id) ?? -1) >= 0) {
      const at = fromHand(room, k.id) ?? deskPlace(room, h, k.id);
      room.carries.push(lyingFade(room.keys, { id: k.id, key: keyOf(h, k.id), port: portEnd(room.port) }, at));
    }
  }
}

/** Start what moves when the queue or the port changes from what the room showed. */
function follow(room: RoomParts, h: KeyHeap, q: Queue): void {
  const was = room.held.plugged,
    gone = was && was.id !== q.plugged?.id ? was : null;
  dropStale(room, q, gone);
  if (q.plugged && q.plugged.id !== was?.id) {
    carryIn(room, h, q.plugged);
  }
  placeKeys(room, q.tray);
  if (!room.known) {
    return;
  }
  if (gone && q.tray.some((k) => k.id === gone.id)) {
    carryBack(room, h, gone);
  }
  startFlights(room, h, { tray: q.tray, gone });
}

/**
 * The port is another PC's from now on (`port`: where that one stands): the key that the last one held stays in it, so no
 * key goes out or comes in for the change. A key still on its way into the last port is in it now.
 */
export function toPort(room: RoomParts, port: Readonly<Stand>): void {
  const { x, y, z, turn } = room.port;
  if (x === port.x && y === port.y && z === port.z && turn === port.turn) {
    return;
  }
  const held = room.held.plugged?.id;
  for (const c of room.carries.filter((k) => k.id === held)) {
    dropCarry(c);
  }
  room.carries = room.carries.filter((c) => c.id !== held);
  room.port = port;
  room.held = { ...room.held, plugged: null };
  room.known = null;
  room.keysKey = '';
}

/** The keys as the snapshot has them: the queue (`tray`, oldest first) on the heap, and the key in the port. */
export function setKeys(room: RoomParts, tray: readonly KeySnap[], plugged: KeySnap | null): void {
  const key = `${tray.map((k) => `${k.id}:${k.type}`).join(',')}|${plugged?.id ?? '-'}`;
  if (key === room.keysKey || !room.heap) {
    return;
  }
  room.keysKey = key;
  learnLooks(room, room.heap, plugged ? [...tray, plugged] : tray);
  const q = { tray, plugged: plugged ? { id: plugged.id } : null };
  follow(room, room.heap, q);
  room.known = new Set(tray.map((k) => k.id));
  room.held = q;
  redraw(room);
}

/** The key the room carries into the port now: the machine does not show it there yet. Null: none. */
export function keyInAir(room: RoomParts): number | null {
  const id = room.held.plugged?.id;
  return room.carries.find((c) => c.id === id)?.id ?? null;
}

/** A key in the air is there: the heap has it from where it came down. */
function comesDown({ heap }: RoomParts, { id, key }: { id: number; key: Group }): void {
  heap?.landed.set(id, { p: key.position.clone(), q: key.quaternion.clone() });
}

/** The time the keys' moves take in a frame of `dt` seconds in which the game's clock ran `game`: the frame's own, or more in a fast game. */
const moveTime = (game: number, dt: number): number => Math.min(Math.max(game / USUAL, dt), FASTEST * dt);

/**
 * A frame of the keys in the air; `t`: the game's clock (s). A new key's letter stops with the pause. A carry and a letter out go on, so no key
 * hangs in the port that the next one goes into. What is over leaves, and its key lies on the heap.
 */
export function mailStep(room: RoomParts, t: number, dt: number): void {
  const game = Math.max(0, t - (room.mailAt ?? t)),
    hand = moveTime(game, dt),
    mail = game > 0 ? hand : 0;
  room.mailAt = t;
  if (room.heap) {
    settleHeap(room.heap, dt);
  }
  if (stepHand(room, dt)) {
    redraw(room);
  }
  if (room.flights.length + room.carries.length === 0) {
    return;
  }
  const there = room.carries.filter((c) => stepCarry(c, hand));
  room.carries = room.carries.filter((c) => !there.includes(c));
  // (a key finished before it was in: its letter waits for it)
  const waits = new Set(room.carries.map((c) => c.id)),
    over = room.flights.filter((f) => !(f.out && waits.has(f.id)) && stepFlight(f, f.out ? hand : mail));
  room.flights = room.flights.filter((f) => !over.includes(f));
  for (const c of there) {
    const lands = c.left === null;
    if (!sendHome(room, c)) {
      if (lands) {
        contact({ what: 'key', at: c.to > 0 ? 'in' : 'lie' });
        comesDown(room, c);
      }
      dropCarry(c);
    }
  }
  for (const f of over) {
    comesDown(room, f);
    dropFlight(f);
  }
  if (there.length + over.length > 0) {
    placeKeys(room, room.held.tray);
    redraw(room);
  }
}
