// A key's letter: a new key comes in one, and a finished key goes back out in one. The letter drifts in over the desk and opens, the key rises
// out of it and is carried down onto its place in the heap in one move (`keyway.ts`); the letter drops away, faded out. A finished key plays the
// same timeline backwards, from the USB port: out of the port, down into the letter, which closes and goes back the way it came. All the maths
// here is pure, on the flight's own time (`keys.ts` drives it).
import { easeWay } from './keyway';
import type { KeyEnd, P3 } from './types';

/** The whole flight, in seconds at the game's usual speed. */
export const MAIL_S = 2.8;
export const ENV_W = 1900,
  ENV_H = 1400;

// the timeline, as fractions of MAIL_S
/** The flap turns between these two. */
export const FLAP0 = 0.34,
  FLAP1 = 0.46;
const SHOW = 0.09,
  FLY_END = 0.24,
  KEY0 = 0.44,
  LEAVE0 = 0.6,
  LEAVE1 = 0.88;
/** The key lies on its place from here on; a finished key's flight starts here, so it leaves the port at once. */
export const KEY1 = 0.9;
/** How far the key's centre sits under the letter's centre while it is still inside, how far behind its paper, and how far it rises straight out of it. */
const RISE_FROM = 190,
  KEY_BACK = 90,
  RISE = 1100;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const sm = (a: number, b: number, u: number) => {
  const t = clamp01((u - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const outCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3;

export interface LetterPose {
  /** Its centre's offset from the stage (3D: y up). */
  x: number;
  y: number;
  rot: number;
  alpha: number;
  /** 1 closed .. -1 open (the flap's turn about the top edge). */ flap: number;
}

/** The letter at `u` (0..1 of the flight), as an offset from where it comes to rest: in from the upper west, a bob, the flap, then away down. */
export function letterPose(u: number): LetterPose {
  const fly = outCubic(u / FLY_END);
  let x = -1700 * (1 - fly),
    y = 1500 * (1 - fly);
  let rot = 0.5 * (1 - fly) - 0.07 * Math.sin(fly * 11) * (1 - fly);
  if (u >= FLY_END) {
    y -= 14 * Math.sin((u - FLY_END) * 40) * Math.max(0, 1 - (u - FLY_END) / 0.1); // a small bob as it settles
  }
  const l = sm(LEAVE0, LEAVE1, u);
  x -= 300 * l;
  y -= 800 * l * l;
  rot -= 0.55 * l;
  return { x, y, rot, alpha: sm(0, SHOW, u) * (1 - l), flap: 1 - 2 * sm(FLAP0, FLAP1, u) };
}

/** The key's end of the way in a letter that rests at `stage`: its centre while it is inside, and the straight rise out of it. */
export const letterEnd = (stage: P3): KeyEnd => ({
  at: { x: stage.x, y: stage.y - RISE_FROM, z: stage.z - KEY_BACK },
  from: { x: 0, y: RISE, z: 0 },
});

/** How far the key is on its way from the letter (0) to its other end (1) at `u`; null while it is in the letter, out of sight. */
export const keyShare = (u: number): number | null => (u < KEY0 ? null : easeWay((u - KEY0) / (KEY1 - KEY0)));
