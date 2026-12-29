// How fast the frames come (`view.ts`). The city is never drawn less often because they come slowly (the owner's rule, 2026-12-26).

/** The share of a new frame's time in the smoothed one. */
const BLEND = 0.05;
/** A gap longer than this (s) is no frame time: the page was hidden, or the loop stood. */
const GAP = 1;

/**
 * Frames faster than `QUICK` (s) come so close that a moving eye takes a city picture two to four frames old (`cityflow.ts`), until they are
 * slower than `QUICK_OUT`. The default limit is quick: 60 a second, which a 160 Hz screen shows as 80, or 53 when the machine does not hold that (`FrameGate`).
 */
const QUICK = 1 / 48;
const QUICK_OUT = 1 / 41;
/**
 * A frame counts for this long at most (s): what matters is how old the last few frames are, and a hitch is one of them. Hitches do not
 * end it, also many: with each frame drawn whole they would only be more, and a picture that a hitch made too old is not shown (`covers`).
 */
const HITCH = 1 / 30;
/** Frames faster than this (s) are rapid, until they are slower than `RAPID_OUT`: a city picture may take two of them. */
const RAPID = 1 / 110,
  RAPID_OUT = 1 / 95;

export class Pace {
  private last = Number.NaN;
  /** The frames come fast (`QUICK`, `RAPID`), and the smoothed time that says so. */
  quick = false;
  rapid = false;
  private short = 1 / 60;

  /** A frame at time `t` (s; the page's own clock: the game's holds in a pause). */
  tick(t = performance.now() / 1000): void {
    const d = t - this.last;
    this.last = t;
    if (d > 0 && d < GAP) {
      this.short += (Math.min(d, HITCH) - this.short) * BLEND;
    }
    this.quick = this.short < (this.quick ? QUICK_OUT : QUICK);
    this.rapid = this.short < (this.rapid ? RAPID_OUT : RAPID);
  }
}
