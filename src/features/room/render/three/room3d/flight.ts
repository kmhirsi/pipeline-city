// A key's letter in 3D (`mailpath.ts` has the timeline): the envelope and its flap, the key it carries, and where they are at a time of the
// flight. A new key flies from the letter onto the heap; a finished one flies backwards, from the port into the letter.
import { Quaternion, Vector3 } from 'three';
import { contact } from '@/app/audio/contacts';
import { disposeTree } from '@/core/render/three/geometry';
import { tag } from '@/core/render/three/pick';
import { envelope, turnFlap } from './envelope';
import { keyModel } from './heap';
import { HEAP } from './heapslots';
import { keyWay, onWay, portWay } from './keyway';
import { ENV_W, FLAP0, FLAP1, KEY1, MAIL_S, keyShare, letterEnd, letterPose } from './mailpath';
import type { Envelope, Group, KeyEnd, KeyWay, P3 } from './types';

/**
 * A letter on its way: the key's id and model, the envelope and where it comes to rest, the key's way out of it and how the key lies at the other
 * end. `out`: a finished key going back. `t`: its time (s). `taken`: the player took the key out of it, so only the letter plays on.
 */
export interface Flight {
  id: number;
  key: Group;
  letter: Envelope;
  stage: P3;
  way: KeyWay;
  q: Quaternion;
  out: boolean;
  t: number;
  taken: boolean;
}

/** The key upright in the letter: its plug down, its broad face to the room. */
const UPRIGHT = new Quaternion()
  .setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));

/** Where a letter comes to rest (3D): over the heap at about head height over the desk (`top`); one that goes `out` west of it, clear of a new one. */
export const stageAt = (top: number, out: boolean): P3 => ({
  x: (HEAP.x0 + HEAP.x1) / 2 - (out ? 600 + ENV_W + 500 : 600),
  y: top + 3600,
  z: HEAP.z0 + 900,
});

/** A new letter for key `id` (its cap `col`), to `end` where it lies as `q`; `out`: it flies backwards, from `end` (the port) into the letter. */
export function makeFlight(
  parent: Group,
  { id, col, end, q }: { id: number; col: string; end: KeyEnd; q: Quaternion },
  { stage, out }: { stage: P3; out: boolean },
): Flight {
  const letter = envelope(),
    key = keyModel(col),
    inside = letterEnd(stage),
    way = out ? portWay(inside, end, true) : keyWay(inside, end);
  letter.env.visible = false;
  key.position.set(inside.at.x, inside.at.y, inside.at.z);
  key.quaternion.copy(UPRIGHT);
  key.visible = false;
  parent.add(letter.env, key);
  if (!out) {
    // (a key that still comes is there for the pick and the tutorial: a press on its letter takes it out)
    tag(letter.env, `key:${id}`);
    tag(key, `key:${id}`);
  }
  return { id, key, letter, stage, way, q, out, t: 0, taken: false };
}

/** Put the letter at the share `v` of its timeline. */
function poseLetter({ letter, stage }: Flight, v: number): void {
  const lp = letterPose(v),
    { env, flap, mats } = letter;
  env.position.set(stage.x + lp.x, stage.y + lp.y, stage.z);
  env.rotation.z = lp.rot;
  turnFlap(flap, lp.flap);
  for (const m of mats) {
    m.opacity = lp.alpha;
  }
  env.visible = lp.alpha > 0.01;
  // (a shadow map knows no opacity: the letter casts once it is mostly there)
  for (const o of env.children) {
    o.castShadow = lp.alpha > 0.5;
  }
}

/** The player takes the key out of its letter: only the letter plays on, and it stands for the key no more. */
export function takeOut(f: Flight): void {
  f.taken = true;
  for (const o of [f.letter.env, f.key]) {
    delete o.userData['id'];
  }
}

/** What is heard of a letter: its flap as it turns (up for a new key, down on a finished one), and the new key as it comes to lie. `was`: the share of its time before this step. */
function heard(f: Flight, was: number): void {
  const now = f.t / MAIL_S,
    [at, then]: ['open' | 'shut', number] = f.out ? ['shut', KEY1 - FLAP1] : ['open', FLAP0];
  if (was < then && now >= then) {
    contact({ what: 'letter', at });
  }
  if (!f.out && !f.taken && was < KEY1 && now >= KEY1) {
    contact({ what: 'key', at: 'lie' });
  }
}

/** Step the letter and its key on by `dt` seconds; true once it is over (the key on the heap, or gone with its letter). */
export function stepFlight(f: Flight, dt: number): boolean {
  const all = f.out ? KEY1 * MAIL_S : MAIL_S;
  const was = f.t / MAIL_S;
  f.t = Math.min(all, f.t + dt);
  heard(f, was);
  const v = f.out ? KEY1 - f.t / MAIL_S : f.t / MAIL_S,
    s = f.taken ? null : keyShare(v);
  poseLetter(f, v);
  f.key.visible = s !== null;
  if (s !== null) {
    const { p, turn } = onWay(f.way, s);
    f.key.position.copy(p);
    f.key.quaternion.copy(UPRIGHT).slerp(f.q, turn);
  }
  return f.t >= all;
}

/** Take a letter away: off the room and its meshes freed. */
export function dropFlight(f: Flight): void {
  for (const o of [f.letter.env, f.key]) {
    o.removeFromParent();
    disposeTree(o);
  }
}
