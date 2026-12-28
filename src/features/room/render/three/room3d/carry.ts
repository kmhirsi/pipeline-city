// A key carried between the heap and the USB port: out of its place, round the case's corner, into the port, and the same way back when it is
// pulled out unserved. The room draws the key in the air; the machine draws it once it is in (`keyInAir`).
import type { Quaternion } from 'three';
import { freeKey, keyMat } from '../usbkey/model';
import { easeWay, portWay, shortWay, standOn } from './keyway';
import { portQ } from './portkey';
import type { Group, KeyEnd, KeyWay, Mesh, MeshStandardMaterial } from './types';

/** The whole way in one direction (s), and how long a key called back on its way takes to turn round. */
export const CARRY_S = 0.85;
const TURN_S = 0.15,
  FADE_S = 0.2;
/** The pace of a key on its way to a PC away from the desk (units a second): `CARRY_S` would throw it across the room. */
const FAR_PACE = 32_000;
/** How long a key that expires on the heap takes to fade (s), the least time of a way, and how fast a key goes a short one (units a second). */
const LIE_FADE_S = 0.4,
  NEAR_S = 0.25,
  NEAR_PACE = 9000;

/**
 * A key on its way: `t` is its time on the way (0 at the desk, `CARRY_S` in the port), `to` where it goes (1 the port, -1 the desk), `pace` how
 * fast its time runs now, -1 to 1. `fade`: it has no place on the full heap, so it shows and goes at the desk's end.
 */
export interface Carry {
  id: number;
  key: Group;
  way: KeyWay;
  /** How it lies at the desk's end, and in the port. */
  q: Quaternion;
  inPort: Quaternion;
  to: 1 | -1;
  pace: number;
  t: number;
  fade: boolean;
  /** Its client took it back: how long it still shows (s). Null: it is still in the game. */
  left: number | null;
  /** The whole way's time (s): `CARRY_S`, less for a key let go near the port. */
  secs: number;
  /** Its way starts where the hand let it go, by the port: called back, it goes on from there to the heap (`sendHome`). */
  near: boolean;
  /** It fades where it lies (`lyingFade`): it goes nowhere. */
  lies: boolean;
  /** Its material, which blends, once it fades; else it shares the heap's. */
  clear: MeshStandardMaterial | null;
}

/** The desk's end of a carry: the place there, how the key lies in it, and whether it has none of its own (`fade`). `near`: where the hand let it go, by the port. */
export interface DeskPlace {
  end: KeyEnd;
  q: Quaternion;
  fade: boolean;
  near?: boolean;
}

const isMesh = (o: { type: string }): o is Mesh => o.type === 'Mesh';

/** Put the key where its time has it. */
function pose(c: Carry): void {
  standOn(c.key, [c.way, easeWay(c.t / c.secs)], [c.q, c.inPort]);
  if (c.fade || c.left !== null) {
    const span = c.lies ? LIE_FADE_S : FADE_S,
      shown = Math.min(1, c.fade ? c.t / FADE_S : 1, (c.left ?? span) / span);
    if (c.clear) {
      c.clear.opacity = shown;
    }
    // (a shadow map knows no opacity: a key casts while it is mostly there)
    for (const o of c.key.children) {
      o.castShadow = shown > 0.5;
    }
  }
}

/** A key that can fade: it takes a material of its own, which blends (`keyPrograms` keeps that one's program). */
function blends(c: Carry): void {
  if (c.clear) {
    return;
  }
  c.clear = keyMat();
  c.clear.transparent = true;
  for (const m of c.key.children.filter(isMesh)) {
    m.material = c.clear;
  }
}

/** The client of a carried key took it back: it fades out on its way. */
export function fadeCarry(c: Carry): void {
  c.left ??= FADE_S;
  blends(c);
}

/** Which key: its id, its model, and the port it goes into or came out of. */
export interface Who {
  id: number;
  key: Group;
  port: KeyEnd;
}

/** Key `id` sets out: from the desk to the port (`to` 1), or back (-1). */
export function makeCarry(parent: Group, { id, key, port, to }: Who & { to: 1 | -1 }, at: DeskPlace): Carry {
  const near = at.near === true,
    way = near ? shortWay(at.end.at, port) : portWay(at.end, port, to < 0),
    long = way.path.getLength(),
    secs = near ? Math.max(NEAR_S, Math.min(CARRY_S, long / NEAR_PACE)) : Math.max(CARRY_S, long / FAR_PACE);
  const c: Carry = {
    id,
    key,
    way,
    q: at.q.clone(),
    inPort: portQ(port.spot?.turn),
    to,
    pace: to,
    t: to > 0 ? 0 : secs,
    fade: at.fade,
    left: null,
    secs,
    near,
    lies: false,
    clear: null,
  };
  if (c.fade) {
    blends(c);
  }
  pose(c);
  parent.add(c.key);
  return c;
}

/** A key that expires where it lies: it fades there. */
export function lyingFade(parent: Group, who: Who, at: DeskPlace): Carry {
  const c = makeCarry(parent, { ...who, to: 1 }, at);
  c.lies = true;
  c.left = LIE_FADE_S;
  blends(c);
  return c;
}

/** A step of `dt` seconds; true once the key is there, or faded out. A key called back slows down, turns round and goes back along its own way. */
export function stepCarry(c: Carry, dt: number): boolean {
  const turn = (2 * dt) / TURN_S;
  c.pace += Math.max(-turn, Math.min(turn, c.to - c.pace));
  if (!c.lies) {
    c.t = Math.max(0, Math.min(c.secs, c.t + c.pace * dt));
  }
  c.left = c.left === null ? null : Math.max(0, c.left - dt);
  pose(c);
  return c.left === 0 || c.t === (c.to > 0 ? c.secs : 0);
}

/** Take a carried key off the room and free it. */
export function dropCarry(c: Carry): void {
  freeKey(c.key, c.clear !== null);
}
