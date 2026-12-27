// The motion of a part coming out of the machine and going back in (the build mode, buildmode3d.ts). Pure: a keyframe list per kind of part (`motion/`) and a
// pose function, so the build mode only moves the part's group by the pose. The removal order comes from the graph (`sim/removal.ts`); this says how each step
// looks. Offsets are in layout units in the machine's frame: +x east (toward the drive cage), +y up the case, +z out of the board toward the glass. Fitting a
// part plays its removal backwards, with the fit wording. A part turns about its own middle (`placed`), never about the machine's origin.

import { must } from '@/core/render/must';
import { curveOf, hermite } from './motion/curve';
import { HOME } from './motion/keys';
import { MOTIONS } from './motion/table';
import type { Motion } from './motion/types';

export { PUMP_TWIST } from './motion/keys';
export type { Motion } from './motion/types';

type V3 = readonly [number, number, number];

/** The motion for a kind of part (every kind has one; an unknown kind gets the plain lift). */
export function motionFor(kind: string): Motion {
  return MOTIONS[kind] ?? must(MOTIONS['tpm'], 'tpm motion');
}

export const motionKinds = (): string[] => Object.keys(MOTIONS);

/** The seconds a motion takes, one way. */
export const motionSeconds = (m: Motion): number => m.keys.reduce((s, x) => s + x.sec, 0);

export interface Pose {
  offset: [number, number, number];
  turn: number;
  /** The loop's hose ends off their fittings (0 on, 1 free): only the hoses read it. */
  slide: number;
  /** The words for this moment. */
  label: string;
  /** 0 at the seat, 1 at the end of the way out. */
  out: number;
  /** How far the part tips about its west foot (rad): a card as it is pulled out end first, an M.2 stick with its screw out. */
  tilt: number;
}

const ease = (t: number): number => t * t * (3 - 2 * t);
const unit = (x: number): number => Math.max(0, Math.min(1, x));

/**
 * The pose `t` seconds into the removal (`dir` 'out') or the fitting ('in': the same keys played backwards, so t = 0 is the part far away and the
 * last moment is the part seated). `t` past the end clamps.
 */
export function poseAt(m: Motion, t: number, dir: 'out' | 'in' = 'out'): Pose {
  const { keys } = m,
    total = motionSeconds(m);
  if (keys.length === 0) {
    return { offset: [...HOME], turn: 0, slide: 0, label: '', out: 0, tilt: 0 };
  }
  const s = Math.max(0, Math.min(total, dir === 'out' ? t : total - t)); // the time along the way out
  const c = curveOf(m);
  let i = 0;
  while (i < keys.length - 1 && s > (c.t[i + 1] ?? 0)) {
    i++;
  }
  const key = must(keys[i], 'keyframe'),
    from = c.t[i] ?? 0,
    h = (c.t[i + 1] ?? 0) - from,
    raw = h > 0 ? unit((s - from) / h) : 1;
  const at = (j: number): number => {
    const v = must(c.v[j], 'curve values'),
      d = must(c.d[j], 'curve slopes');
    return hermite({ y0: v[i] ?? 0, y1: v[i + 1] ?? 0, m0: d[i] ?? 0, m1: d[i + 1] ?? 0 }, h, raw);
  };
  const offset: [number, number, number] = [at(0), at(1), at(2)];
  // (a hold presses a stick or the CPU in a little as its latches are worked, zero at both ends; any other part stands still)
  if (key.hold === true && m.press !== undefined) {
    offset[2] -= m.press * Math.sin(Math.PI * raw);
  }
  const reach = Math.hypot(...must(keys.at(-1), 'last keyframe').at) || 1,
    first = keys.find((x) => x.at !== HOME)?.at ?? HOME;
  return {
    offset,
    turn: at(3),
    slide: at(4),
    label: dir === 'out' ? key.remove : key.fit,
    out: Math.min(1, Math.hypot(...offset) / reach),
    tilt: at(5) + (m.tilt ?? 0) * Math.sin(Math.PI * Math.min(1, Math.hypot(...offset) / (Math.hypot(...first) || 1))),
  };
}

/**
 * Where a part's group goes for a pose: its turn is about `pivot` (the part's own middle, x and y in the group's parent frame), not about the parent's
 * origin. The parts are built at the machine's origin with absolute coordinates, so a plain `rotation.z` would swing a part around that far-off point.
 */
// oxlint-disable-next-line eslint/max-params -- a positional signature that buildmotion.test.ts calls
export function placed(base: V3, pivot: readonly [number, number], turn: number, offset: V3): [number, number, number] {
  const cs = Math.cos(turn),
    sn = Math.sin(turn),
    dx = base[0] - pivot[0],
    dy = base[1] - pivot[1];
  return [pivot[0] + cs * dx - sn * dy + offset[0], pivot[1] + sn * dx + cs * dy + offset[1], base[2] + offset[2]];
}

/** Where a group that stands at `at` goes when the part tips by `tilt` about its foot (`foot`: x and z, the part's west end at its seat's height, moved with the part). */
export function tippedAt(at: V3, foot: readonly [number, number], tilt: number): [number, number, number] {
  const cs = Math.cos(tilt),
    sn = Math.sin(tilt),
    dx = at[0] - foot[0],
    dz = at[2] - foot[1];
  return [foot[0] + cs * dx + sn * dz, at[1], foot[1] - sn * dx + cs * dz];
}

/** How long (s) a part takes to fade at the far end of its way, at most `FADE_SHARE_MAX` of its last stretch: it stays solid until it is nearly out of the picture. */
const FADE_SECONDS = 0.15,
  FADE_SHARE_MAX = 0.35;

/**
 * How solid a part is drawn `t` seconds into a motion (`PartFade`): 1 at its seat and along most of the way, fading to 0 over the last moment of
 * the way out, so it never pops out of sight; going in ('in') it comes from 0 at the far end. A part that does not travel (a hold alone) stays solid.
 */
export function solidAt(m: Motion, t: number, dir: 'out' | 'in' = 'out'): number {
  const total = motionSeconds(m);
  if (m.keys.every((x) => x.hold === true)) {
    return 1;
  }
  const last = must(m.keys.at(-1), 'last keyframe'),
    s = Math.max(0, Math.min(total, dir === 'out' ? t : total - t)),
    f = Math.min(FADE_SECONDS, last.sec * FADE_SHARE_MAX);
  return f > 0 ? 1 - ease(unit((s - (total - f)) / f)) : 1;
}

/**
 * How far a socket's latches are open (0 shut, 1 open) `t` seconds into a motion whose first key is the hold that works them: they open during that
 * hold when the part comes out ('out') and stay open while it is away; going in ('in') they are open until the part is seated, then close.
 */
export function latchOpen(m: Motion, t: number, dir: 'out' | 'in'): number {
  const holdSec = m.keys[0]?.sec ?? 0,
    first = holdSec === 0 ? 1 : holdSec,
    total = motionSeconds(m),
    s = Math.max(0, Math.min(total, dir === 'out' ? t : total - t)),
    u = Math.min(1, s / first);
  return ease(u);
}

/** How long a part that went in settles for (s), from the moment it lands. */
export const SETTLE_SECONDS = 0.2;
/** How far past its seat a part dips as it lands (layout units), when its motion does not say (`Motion.dip`). */
const DIP = 15;

/** When a part on its way in lands on its seat (s): its latches and screws are worked after that. */
function landsAt(m: Motion): number {
  const free = m.keys.findIndex((x) => x.hold !== true);
  return m.keys.slice(Math.max(0, free)).reduce((s, x) => s + x.sec, 0);
}

/** The seconds a motion lasts one way, the settle of a part that went in counted. */
export const waySeconds = (m: Motion, dir: 'out' | 'in'): number =>
  dir === 'in' ? Math.max(motionSeconds(m), landsAt(m) + SETTLE_SECONDS) : motionSeconds(m);

/** How far a part on its way in stands past its seat `t` seconds into it: it gives a little as it lands, along the way it came, and comes back with no rebound. */
export function dipAt(m: Motion, t: number): V3 {
  const u = unit((t - landsAt(m)) / SETTLE_SECONDS),
    way = m.keys.map((x) => x.at).find((x) => Math.hypot(...x) > 0) ?? HOME,
    k = (-(m.dip ?? DIP) * Math.sin(Math.PI * u) ** 2) / (Math.hypot(...way) || 1);
  return [way[0] * k, way[1] * k, way[2] * k];
}

/** What a part does at a moment of its motion: its latches or screws start to come undone, it leaves its seat, it lands, they are worked, they are home. */
export type Touch = 'free' | 'off' | 'seat' | 'fix' | 'shut';

/** How long (s) after the part lands its screws or its lever are taken up. */
const FIX_AFTER = 0.05;

/** How long (s) a part stands at its seat before it first moves on its way out: the holds, and a rest that is no hold (a case set down). */
function restSeconds(m: Motion): number {
  const first = m.keys.findIndex((x) => x.hold !== true && (Math.hypot(...x.at) > 0 || (x.slide ?? 0) > 0));
  return m.keys.slice(0, Math.max(0, first)).reduce((s, x) => s + x.sec, 0);
}

/** The touches of a motion with their times (s), in order. */
function touchTimes(m: Motion, dir: 'out' | 'in'): [Touch, number][] {
  const rest = restSeconds(m),
    fixed = m.keys[0]?.hold === true,
    lands = motionSeconds(m) - rest;
  if (dir === 'out') {
    return fixed
      ? [
          ['free', 0],
          ['off', rest],
        ]
      : [['off', rest]];
  }
  return fixed
    ? [
        ['seat', lands],
        ['fix', lands + FIX_AFTER],
        ['shut', motionSeconds(m)],
      ]
    : [['seat', lands]];
}

/** The touches that come after `from` and up to `to` seconds into a motion (one at its very start comes with its first step). */
export const touchesIn = (m: Motion, dir: 'out' | 'in', { from, to }: { from: number; to: number }): Touch[] =>
  touchTimes(m, dir)
    .filter(([, t]) => t <= to && (t > from || (t === 0 && from === 0)))
    .map(([name]) => name);
