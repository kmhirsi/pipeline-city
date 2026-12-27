// How each part of a server moves (docs/render/rack.md "The movements"): for each movement, its channels as keys of [seconds along the way out, value]. A pose from
// 0 (in its place) to 1 (out) is the share of that time, so a movement played at an even pace takes its real seconds, and the way in is the way out played
// backwards. The curve through the keys is the PC builder's (`motion/curve.ts`): nothing overshoots a key, nothing starts or stops at once. Pure: numbers only.
import { hermite, slopes } from '../motion/curve';

export type Keys = readonly (readonly [sec: number, value: number])[];
export interface Move<C extends string = string> {
  /** The seconds of the whole way out. */
  sec: number;
  way: Readonly<Record<C, Keys>>;
  /** The part is carried away at the end: it fades over the last moment, and at 1 it is not there. */
  gone?: boolean;
}

const unit = (x: number): number => Math.max(0, Math.min(1, x));
export const ease = (x: number): number => {
  const t = unit(x);
  return t * t * (3 - 2 * t);
};

const slopesOf = new WeakMap<Keys, number[]>();

/** The value of some keys at `s`: a movement's at the seconds along its way, a lane's at a place on it (`airlanes.ts`). */
export function along(keys: Keys, s: number): number {
  const i = keys.findIndex(([t]) => t >= s),
    [t1, y1] = keys[i] ?? keys.at(-1) ?? [0, 0],
    [t0, y0] = keys[i - 1] ?? [t1, y1],
    h = t1 - t0;
  if (h <= 0) {
    return y1;
  }
  let d = slopesOf.get(keys);
  if (!d) {
    d = slopes(
      keys.map(([t]) => t),
      keys.map(([, y]) => y),
    );
    slopesOf.set(keys, d);
  }
  return hermite({ y0, y1, m0: d[i - 1] ?? 0, m1: d[i] ?? 0 }, h, (s - t0) / h);
}

/** A movement at the pose `u` (0 to 1). */
export function moveAt<C extends string>({ sec, way }: Move<C>, u: number): Record<C, number> {
  const s = unit(u) * sec,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the loop fills every channel of the movement
    out = {} as Record<C, number>;
  for (const c in way) {
    if (Object.hasOwn(way, c)) {
      out[c] = along(way[c], s);
    }
  }
  return out;
}

/** How long a part takes to fade at the end of its way (s). */
const FADE = 0.2;
/** How solid a part is at the pose `u`: a part that is carried away fades at the end of its way and is gone at 1. */
export const solidAt = ({ sec, gone = false }: Move, u: number): number =>
  gone ? 1 - ease((unit(u) * sec - (sec - FADE)) / FADE) : 1;

/** One screw after the other, from `from` seconds, `each` seconds a screw: the keys of the screw that comes out as number `k`. */
const inTurn = (k: number, { from = 0, each }: { from?: number; each: number }): Keys => [
  [from + k * each, 0],
  [from + (k + 1) * each, 1],
];

/** On its rails: the thumbscrews of its ears (0 to 1), then the way out (0 to 1): it gathers way and comes to rest softly on its stops. */
export const SLIDE: Move<'ears' | 'way'> = {
  sec: 1.9,
  way: {
    ears: inTurn(0, { each: 0.35 }),
    way: [
      [0.3, 0],
      [0.6, 0.06],
      [1.45, 0.9],
      [1.9, 1],
    ],
  },
};
/** The cable arm lets go of the server and swings aside, so that a supply can come out. */
export const ARM: Move<'latch' | 'swing'> = {
  sec: 1,
  way: {
    latch: inTurn(0, { each: 0.2 }),
    swing: [
      [0.2, 0],
      [1, 1],
    ],
  },
};
/** The lid: its lever turns up, which drives the lid back off its hooks (mm); then it comes up (mm), its rear end first (rad). */
export const LID: Move<'lever' | 'back' | 'rise' | 'tilt'> = {
  sec: 1.7,
  gone: true,
  way: {
    lever: inTurn(0, { each: 0.4 }),
    back: [
      [0.12, 0],
      [0.42, 14],
    ],
    rise: [
      [0.48, 0],
      [0.72, 9],
      [1.25, 130],
      [1.7, 300],
    ],
    tilt: [
      [0.48, 0],
      [0.78, 0.05],
      [1.7, 0.09],
    ],
  },
};
/** The air guide: straight up between the fans and the cards (mm). */
export const GUIDE: Move<'rise' | 'tilt'> = {
  sec: 1,
  gone: true,
  way: {
    rise: [
      [0, 0],
      [0.18, 4],
      [0.62, 105],
      [1, 260],
    ],
    tilt: [
      [0.3, 0],
      [1, 0.07],
    ],
  },
};
/** The riser: its two grips turn up, then it comes out of its socket with its cards on it, and stays there (mm). */
export const RISER: Move<'grips' | 'rise'> = {
  sec: 1.1,
  way: {
    grips: inTurn(0, { each: 0.22 }),
    rise: [
      [0.2, 0],
      [0.38, 7],
      [1.1, 165],
    ],
  },
};
/** A fan module: its handle stands up, the plug lets go, then straight up out of the wall (mm). */
export const FAN: Move<'handle' | 'rise'> = {
  sec: 1,
  gone: true,
  way: {
    handle: inTurn(0, { each: 0.2 }),
    rise: [
      [0.18, 0],
      [0.32, 7],
      [0.66, 98],
      [1, 235],
    ],
  },
};
/** The seconds a heatsink's screw takes. */
const TURN = 0.32;
/** A heatsink: its captive screws one after the other (`SINK_UNDO`), a small twist that breaks the paste (rad), then up (mm). */
export const HEATSINK: Move<'s0' | 's1' | 's2' | 's3' | 'twist' | 'rise'> = {
  sec: 4 * TURN + 1.15,
  gone: true,
  way: {
    s0: inTurn(0, { each: TURN }),
    s1: inTurn(1, { each: TURN }),
    s2: inTurn(2, { each: TURN }),
    s3: inTurn(3, { each: TURN }),
    twist: [
      [4 * TURN, 0],
      [4 * TURN + 0.18, 1],
      [4 * TURN + 0.5, 0],
    ],
    rise: [
      [4 * TURN + 0.05, 0],
      [4 * TURN + 0.3, 3],
      [4 * TURN + 0.72, 95],
      [4 * TURN + 1.15, 240],
    ],
  },
};
/** A socket's load plate: its three screws, then its springs throw it open (0 to 1). */
export const PLATE: Move<'s0' | 's1' | 's2' | 'open'> = {
  sec: 1.45,
  way: {
    s0: inTurn(0, { each: 0.25 }),
    s1: inTurn(1, { each: 0.25 }),
    s2: inTurn(2, { each: 0.25 }),
    open: [
      [0.75, 0],
      [0.86, 0.12],
      [1.45, 1],
    ],
  },
};
/** A processor: the rail frame tips up with it, its carrier slides out of the rails (mm), then it is lifted away (mm). */
export const PROCESSOR: Move<'tip' | 'slide' | 'rise'> = {
  sec: 1.6,
  gone: true,
  way: {
    tip: inTurn(0, { each: 0.4 }),
    slide: [
      [0.38, 0],
      [0.55, 8],
      [1.05, 82],
      [1.6, 110],
    ],
    rise: [
      [0.95, 0],
      [1.6, 150],
    ],
  },
};
/** A drive: the tab is pressed, the lever swings out and its cam draws the plugs apart, then the caddy comes out (mm). */
export const CADDY: Move<'tab' | 'lever' | 'way'> = {
  sec: 1.55,
  gone: true,
  way: {
    tab: [
      [0, 0],
      [0.1, 1],
      [0.35, 1],
      [0.5, 0],
    ],
    lever: [
      [0.08, 0],
      [0.42, 1],
    ],
    way: [
      [0.3, 0],
      [0.46, 5],
      [1.05, 122],
      [1.55, 270],
    ],
  },
};
/** A supply: its handle folds down, the latch is pressed, the plug lets go, then it comes out to the rear (mm). */
export const SUPPLY_MOVE: Move<'handle' | 'latch' | 'way'> = {
  sec: 1.65,
  gone: true,
  way: {
    handle: inTurn(0, { each: 0.28 }),
    latch: [
      [0.18, 0],
      [0.3, 1],
      [0.6, 1],
      [0.75, 0],
    ],
    way: [
      [0.3, 0],
      [0.5, 9],
      [1.2, 200],
      [1.65, 330],
    ],
  },
};
