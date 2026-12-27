// How each case's side panel opens (case3d.ts): a pure pose of how far open it is (`t`, 0 shut, 1 open), and how `t` runs over time (`stepDoor`),
// with a curve of its own each way. Every panel ends swung out on a vertical axis at its front edge, standing toward the viewer east of the case,
// clear of the view of the inside. The Mini's steel panel first lets go of its two thumbscrews, slides back off its hooks and comes away; the
// Micro's pops out of its push latches; the Mid's glass door swings on its hinges and settles with a small overshoot; the Full tower's heavy
// glass door is damped. A panel sent the other way halfway turns round from where it is, with the speed it has.
import type { CaseKind } from '@/features/room/render/shell/casedecor';

/** `slide`: units the panel moves back (toward the rear wall, -x); `out`: units it comes off the body (+z); `swing`: radians about its front edge; `screws`: 0..1 how far the thumbscrews are undone. */
export interface DoorPose {
  slide: number;
  out: number;
  swing: number;
  screws: number;
}

/** How long a full opening takes, in seconds. */
export const DOOR_SECONDS: Record<CaseKind, number> = { oem: 1.3, matte: 1, gamer: 1, show: 1.4 };
/** How far an open panel stands out: past square, so its far end leans away from the inside. */
export const SWING = (105 * Math.PI) / 180;
/** The share of it that the panel of the PC on the bench opens, 88 degrees: from 93 on, the full tower's goes through the back of the desk's chair. */
export const BENCH_SWING = 88 / 105;

/**
 * Does the shut panel show the inside (a window over the board)? The Mini's steel side shows nothing and the Micro's tinted window only the upper
 * part: a step that plays behind them cannot be seen, so the panel must be open for it (Build my PC keeps it open for them, `BuildStage.door`).
 */
export const DOOR_SEES: Record<CaseKind, boolean> = { oem: false, matte: false, gamer: true, show: true };

/** The panel is clear of the inside, for a part that comes in from the viewer's side, once it has swung this far (of `SWING`). */
const CLEAR = 0.75;
/** How far past open a panel may go: 3 degrees of `SWING`. */
export const OVER = 3 / 105;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** The part of `t` between `a` and `b`, 0 to 1. */
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const inOut = (u: number) => u * u * (3 - 2 * u);
const outCubic = (u: number) => 1 - (1 - u) ** 3;

/** The share of the way done at the share `u` of the time. */
type Ease = (u: number) => number;
/** The steel panels: `doorPose` eases each of their steps. */
const even: Ease = (u) => u;
/** A heavy door: it gathers way from rest, and a damper brings it to rest. */
const damped: Ease = (u) => 1 - (1 - u ** 1.6) ** 3;
/** The same start, then past the end by less than `OVER` and back (a door on free hinges). */
const springy: Ease = (u) => {
  const c = 0.85,
    w = u ** 1.6 - 1;
  return 1 + (c + 1) * w ** 3 + c * w ** 2;
};
/** Each panel's way shut and its way open: nothing goes past the case as it shuts. */
const EASES: Record<CaseKind, readonly [shut: Ease, open: Ease]> = {
  oem: [even, even],
  matte: [even, even],
  gamer: [damped, springy],
  show: [damped, damped],
};

/** A panel's motion: how far open it is, and the way it is on. */
export interface DoorSwing {
  /** How far open now: 0 shut, 1 open, a little more while the Mid's glass overshoots. */
  t: number;
  /** Where it goes, and where this way began. */
  to: 0 | 1;
  from: number;
  /** The share of this way's time that has passed (1: at rest), and the time it takes (s). */
  u: number;
  seconds: number;
  /** The speed it still had when it was sent this way (0 from rest): it dies out along the way. */
  carry: number;
}

/** A panel at rest, shut. */
export const doorAtRest = (): DoorSwing => ({ t: 0, to: 0, from: 0, u: 1, seconds: 1, carry: 0 });

/** Does the panel still move, or is it to go to `want` and has not started? */
export const doorSwings = (d: DoorSwing, want: 0 | 1): boolean => d.u < 1 || d.to !== want;

/** Where the way `d` stands at the share `u` of its time. */
const along = (d: DoorSwing, kind: CaseKind, u: number): number =>
  Math.max(0, Math.min(1 + OVER, d.from + (d.to - d.from) * EASES[kind][d.to](u) + d.carry * u * (1 - u) ** 3));

/** A small share of a way's time, to read a speed over. */
const TICK = 1e-3;
/** The least share of a full opening's time that a way takes, however short it is. */
const SHORTEST = 0.65;

/** The way to `want` from where the panel stands: a part of a full opening's time, and the speed it has goes on into it. */
function turnRound(d: DoorSwing, kind: CaseKind, want: 0 | 1): DoorSwing {
  const way = want - d.t,
    seconds = DOOR_SECONDS[kind] * Math.max(SHORTEST, Math.abs(way)),
    next: DoorSwing = { t: d.t, to: want, from: d.t, u: 0, seconds, carry: 0 };
  if (d.u > TICK && d.u < 1) {
    const speed = (d.t - along(d, kind, d.u - TICK)) / (TICK * d.seconds);
    next.carry = speed * seconds - (way * EASES[kind][want](TICK)) / TICK;
  }
  return next;
}

/** The panel after `dt` seconds toward `want` (1 open, 0 shut). A negative or NaN `dt` is no step; it ends exactly at `want`. */
export function stepDoor(d: DoorSwing, want: 0 | 1, { dt, kind }: { dt: number; kind: CaseKind }): DoorSwing {
  const way = d.to === want ? d : turnRound(d, kind, want),
    u = dt > 0 ? Math.min(1, way.u + dt / way.seconds) : way.u;
  return { ...way, u, t: u < 1 ? along(way, kind, u) : want };
}

/** How far open each panel is as it meets the body, or comes off it: the steel ones hang on hooks or latches past that, the glass ones touch at the end. */
const MEETS: Record<CaseKind, number> = { oem: 0.33, matte: 0.03, gamer: 0.015, show: 0.015 };
/** How far open the Mini's panel still is when its thumbscrews start to go in (`doorPose`'s `screws`). */
const SCREWS_FROM = 0.16;

/** What a panel does at a moment of its way: it is let go of, it comes off the body, it meets the body again, its screws go in. */
export type DoorTouch = 'free' | 'off' | 'home' | 'fix';

/** What the panel did between two of its poses (`was`, `now`: how far open). */
export function doorTouches(kind: CaseKind, was: number, now: number): DoorTouch[] {
  const meets = MEETS[kind],
    out: DoorTouch[] = [];
  if (was === 0 && now > 0) {
    out.push('free');
  }
  if (was < meets && now >= meets) {
    out.push('off');
  }
  if (was > meets && now <= meets) {
    out.push('home');
  }
  if (kind === 'oem' && was > SCREWS_FROM && now <= SCREWS_FROM) {
    out.push('fix');
  }
  return out;
}

export function doorPose(kind: CaseKind, t: number): DoorPose {
  const u = clamp(t),
    glass = SWING * Math.max(0, Math.min(1 + OVER, t));
  const poses: Record<CaseKind, () => DoorPose> = {
    oem: () => ({
      screws: inOut(span(u, 0, 0.16)),
      slide: 240 * inOut(span(u, 0.14, 0.34)),
      out: 70 * inOut(span(u, 0.32, 0.4)),
      swing: SWING * inOut(span(u, 0.38, 1)),
    }),
    matte: () => ({
      screws: 0,
      slide: 0,
      out: 45 * outCubic(span(u, 0, 0.18)),
      swing: SWING * inOut(span(u, 0.12, 1)),
    }),
    gamer: () => ({ screws: 0, slide: 0, out: 0, swing: glass }),
    show: () => ({ screws: 0, slide: 0, out: 0, swing: glass }),
  };
  return poses[kind]();
}

/** The first of 200 steps from 0 to 1 that `is` holds for (1 when none does). */
function firstOf(is: (x: number) => boolean): number {
  for (let i = 0; i <= 200; i++) {
    if (is(i / 200)) {
      return i / 200;
    }
  }
  return 1;
}

/**
 * How far open (`DoorSwing.t`) a step waits for before its work starts: the panel is clear by then. The Mini's panel first lets go of its
 * screws and slides off, so it is the last to be clear.
 */
export const doorWait = (kind: CaseKind): number => firstOf((t) => doorPose(kind, t).swing >= CLEAR * SWING);

/** The seconds a shut panel takes to be clear (`doorWait`). */
export const doorWaitSeconds = (kind: CaseKind): number => {
  const clear = doorWait(kind);
  return DOOR_SECONDS[kind] * firstOf((u) => EASES[kind][1](u) >= clear);
};

/**
 * How long a panel stays open after what held it open lets go (s): a part's move, a drag, a step of a Build my PC job. The next move finds it
 * open; then the zoom decides (`machine/door.ts`). The stage and the game share the machine, so both wait this long.
 */
export const DOOR_LINGER = 1.5;

/** The time left of a panel's stay (`DOOR_LINGER`) after a frame of `dt` seconds: it does not run while the panel is held (`held`). */
export const lingerStep = (left: number, held: boolean, dt: number): number => (held ? left : Math.max(0, left - dt));

/** How near (of a full opening) a panel is to a point of its swing to count as there. */
const DOOR_NEAR = 0.01;

/**
 * Has a panel at `t` (0 shut, 1 open; null: the case has none) swung to `to`: at least that far when `open`, at most when not? Build my PC's
 * steps and the game's parts both wait on this, so no part moves through a panel that is still in its way.
 */
export const doorAt = (t: number | null, to: number, open: boolean): boolean =>
  t === null || (open ? t >= to - DOOR_NEAR : t <= to + DOOR_NEAR);

/** Is a panel at `t` clear of the inside (`doorWait`)? A part's way in or out starts only then, on the stage and in the game. */
export const doorClear = (kind: CaseKind, t: number | null): boolean => doorAt(t, doorWait(kind), true);
