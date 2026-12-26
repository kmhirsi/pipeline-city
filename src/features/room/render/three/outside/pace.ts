// How fast the frames come (`view.ts`). At Medium the still city is drawn less often while they come slowly: on a GPU that cannot hold the
// frame rate, the city's draw is a large share of what a frame costs, and on one that can, the traffic keeps High's beat.

/** Frames slower than this (s, smoothed) are slow; they are fast again under `FAST` (two edges: the beat does not flip on one long frame). */
export const SLOW = 1 / 40;
export const FAST = 1 / 52;
/** The share of a new frame's time in the smoothed one. */
const BLEND = 0.05;
/**
 * A frame counts for this long at most (s): one hitch among fast frames is not a slow GPU. (Not less: a GPU that falls behind takes a few
 * short frames, then holds one for all their work, and the mean is what counts.)
 */
const LONG = 0.25;
/** A gap longer than this (s) is no frame time: the page was hidden, or the loop stood. */
const GAP = 1;

/**
 * Frames faster than `QUICK` (s) come so close that a moving eye takes a city picture two to four frames old (`cityflow.ts`), until they are
 * slower than `QUICK_OUT`: at 60 a second each frame has a picture of its own.
 */
const QUICK = 1 / 75;
const QUICK_OUT = 1 / 65;
/** A frame counts for this long at most in that (s): what matters is how old the last few frames are, and a hitch is one of them. */
const HITCH = 1 / 30;

export class Pace {
  private dt = 1 / 60;
  private last = Number.NaN;
  private slow = false;
  /** The frames come fast (`QUICK`), and the smoothed time that says so. */
  quick = false;
  private short = 1 / 60;

  /** A frame at time `t` (s; the page's own clock: the game's holds in a pause). True while the frames come slowly. */
  tick(t = performance.now() / 1000): boolean {
    const d = t - this.last;
    this.last = t;
    if (d > 0 && d < GAP) {
      this.dt += (Math.min(d, LONG) - this.dt) * BLEND;
      this.short += (Math.min(d, HITCH) - this.short) * BLEND;
    }
    this.slow = this.dt > (this.slow ? FAST : SLOW);
    // (a GPU that falls behind takes short frames too, between its long ones: the mean says so)
    this.quick = !this.slow && this.short < (this.quick ? QUICK_OUT : QUICK);
    return this.slow;
  }
}
