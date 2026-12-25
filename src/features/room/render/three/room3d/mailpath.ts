// A key's letter: a new key comes in one, and a finished key goes back out in one. The letter drifts in over the desk and opens, the key rises
// out of it and is carried down onto its place in the heap; the letter drops away, faded out. A finished key plays the same path backwards,
// from the USB port: out of the port, up into the letter, which closes and goes back the way it came. All the maths here is pure, on the
// game's clock (`keys.ts` drives it, so it stops with the pause).

/** The whole flight, in game seconds. */
export const MAIL_S = 3.6;
export const ENV_W = 1900,
  ENV_H = 1400;

// the timeline, as fractions of MAIL_S
const FLY_END = 0.24,
  FLAP0 = 0.34,
  FLAP1 = 0.46,
  RISE0 = 0.46,
  CARRY0 = 0.64,
  CARRY1 = 0.9,
  LEAVE0 = 0.6,
  LEAVE1 = 0.88;
/** How far the key's centre sits under the letter's centre while it is still inside, and how far it rises out of it. */
const RISE_FROM = 190,
  RISE = 700;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const sm = (a: number, b: number, u: number) => {
  const t = clamp01((u - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const outCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3;

/** A point in the room (3D: y up). */
export interface P3 {
  x: number;
  y: number;
  z: number;
}

export interface LetterPose {
  /** Its centre's offset from the stage (3D: y up). */
  x: number;
  y: number;
  rot: number;
  alpha: number;
  /** 1 closed .. -1 open (the flap's vertical scale about the top edge). */ flap: number;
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
  return { x, y, rot, alpha: Math.min(1, u / 0.04) * (1 - l), flap: 1 - 2 * sm(FLAP0, FLAP1, u) };
}

type MailPhase = 'wait' | 'rise' | 'carry' | 'settle';
export interface KeyPose {
  phase: MailPhase;
  p: P3;
  /** How far the key has turned from upright in the letter (0) to how it lies at its end (1). */
  turn: number;
}

/** Where the key's end is: its centre there, and the way it comes to it on the last stretch (the heap: from above; the port: from the west). */
export interface KeyEnd {
  at: P3;
  from: P3;
}

/** The key's centre at `u`: in the letter at `stage`, rising out of it, carried over to `end` and onto it, then there. */
export function keyPose(u: number, stage: P3, end: KeyEnd): KeyPose {
  const low = stage.y - RISE_FROM;
  if (u < RISE0) {
    return { phase: 'wait', p: { x: stage.x, y: low, z: stage.z }, turn: 0 };
  }
  if (u < CARRY0) {
    const r = sm(0, 1, (u - RISE0) / (CARRY0 - RISE0));
    return { phase: 'rise', p: { x: stage.x, y: low + RISE * r, z: stage.z }, turn: 0 };
  }
  if (u >= CARRY1) {
    return { phase: 'settle', p: { ...end.at }, turn: 1 };
  }
  const s = sm(0, 1, (u - CARRY0) / (CARRY1 - CARRY0)),
    a = { x: stage.x, y: low + RISE, z: stage.z },
    b = end.at,
    p1 = { x: a.x + 0.25 * (b.x - a.x), y: Math.max(a.y, b.y) + 650, z: a.z + 0.25 * (b.z - a.z) },
    p2 = { x: b.x + end.from.x, y: b.y + end.from.y, z: b.z + end.from.z };
  const k = 1 - s,
    w = [k * k * k, 3 * k * k * s, 3 * k * s * s, s * s * s] as const;
  const at = (f: (q: P3) => number) => w[0] * f(a) + w[1] * f(p1) + w[2] * f(p2) + w[3] * f(b);
  return { phase: 'carry', p: { x: at((q) => q.x), y: at((q) => q.y), z: at((q) => q.z) }, turn: sm(0.1, 0.85, s) };
}
