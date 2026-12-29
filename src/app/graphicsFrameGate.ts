// The frame loop's limit: `loopLimit` gives it and `FrameGate` holds the loop to it.
import { Refresh } from './graphicsRefresh';

/** Drawn frames for one reading of the pace. */
const FRAMES = 40;
/** Over this share of late frames the pace is one the machine does not hold. */
const LATE = 0.2;
/**
 * A frame that comes this late (ms) says that the page or the driver stood still a moment, not that the pace is too fast: a reading forgives so
 * many. (The slower step would not have helped, and the player would see it for seconds.)
 */
const STILL_MS = 50,
  FORGIVEN = 4;
/**
 * The wait before a faster pace is tried again (ms): the first, and the longest. It doubles at each try that fails within `HELD_MS`, and starts
 * over after a pace that held, and as soon as the page's own work, which took the pace, fits it again (`drew`): what is slow then (a room that
 * loads, a view that is built) soon ends, and the player must not wait minutes for the pace.
 */
const TRY_MS = 1000,
  TRY_MOST_MS = 160_000,
  HELD_MS = 30_000;
/** The page's own work fits a pace that leaves it this share of a frame. */
const FITS = 0.8;
/** No pace is slower than this for being late (ms a frame). */
const SLOWEST_MS = 34;

/** The most refreshes of `screen` ms for a frame that do not go under `fps`. (A hundredth over counts as even: a clock is never exact.) */
const stepAt = (fps: number, screen: number): number => Math.max(1, Math.floor(1000 / fps / screen + 0.05));

/**
 * Holds a frame loop to `fps` with an even step: each drawn frame stays up for the same number of the screen's refreshes, the slowest step that
 * is not under the limit (60 on a 160 Hz screen: 2 of them, 80 a second, as 3 would be 53; on 144 Hz: 2, 72 a second). A step that varies
 * between 2 and 3 looks like a stutter with no frame late. When the machine does not hold the step, it takes one refresh more, and tries again
 * later.
 */
export class FrameGate {
  private readonly refresh = new Refresh();
  private last = -Infinity;
  private fps = 0;
  /** Refreshes added to the step because frames came late. */
  private extra = 0;
  private frames = 0;
  private late = 0;
  /** The late frames after a standstill, of those the reading forgives. */
  private stills = 0;
  private tryAt = Infinity;
  private wait = TRY_MS;
  /** When the faster pace in use was tried. */
  private triedAt = -Infinity;
  /** The page's own work since the last reading (ms), and whether that work took the pace. */
  private work = 0;
  private busy = false;

  /** May this frame draw? */
  ready(now: number, fps: number): boolean {
    this.refresh.tick(now);
    if (fps !== this.fps) {
      this.fps = fps;
      this.start(0);
    }
    const screen = this.refresh.ms,
      gone = now - this.last;
    if (!fps) {
      this.last = now;
      return true;
    }
    if (!screen) {
      return this.limited(now, gone);
    }
    const count = stepAt(fps, screen) + this.extra;
    if (gone < (count - 0.5) * screen) {
      return false;
    }
    this.last = now;
    this.judge(now, { gone, count, screen });
    return true;
  }

  /** The page worked `ms` on the frame that `ready` let through. */
  drew(ms: number): void {
    this.work += ms;
  }

  /** The limit before the screen's rate is known. */
  private limited(now: number, gone: number): boolean {
    if (gone < 1000 / this.fps - 1) {
      return false;
    }
    this.last = now;
    return true;
  }

  private start(extra: number): void {
    this.extra = extra;
    this.frames = 0;
    this.late = 0;
    this.stills = 0;
    this.work = 0;
  }

  /** Counts a drawn frame, and changes the step when too many came late or when it is time to try a faster one. */
  private judge(now: number, { gone, count, screen }: { gone: number; count: number; screen: number }): void {
    this.frames += 1;
    if (gone > (count + 0.5) * screen) {
      if (gone >= STILL_MS && this.stills < FORGIVEN) {
        this.stills += 1;
      } else {
        this.late += 1;
      }
    }
    if (this.frames < FRAMES) {
      return;
    }
    const slow = this.late > FRAMES * LATE,
      work = this.work / FRAMES,
      fits = (ms: number): boolean => work <= ms * FITS;
    if (slow && (count + 1) * screen <= SLOWEST_MS) {
      this.start(this.extra + 1);
      // (the try failed at once: the next one waits longer)
      const failed = now - this.triedAt < HELD_MS;
      this.wait = failed ? Math.min(this.wait * 2, TRY_MOST_MS) : TRY_MS;
      this.triedAt = -Infinity;
      this.tryAt = now + this.wait;
      this.busy = !fits(count * screen);
    } else if (!slow && this.busy && fits((count - 1) * screen)) {
      // (what took the pace has ended: it is tried at once)
      this.busy = false;
      this.wait = TRY_MS;
      this.faster(now);
    } else if (!slow && this.extra > 0 && now >= this.tryAt) {
      this.faster(now);
    } else {
      this.start(this.extra);
    }
  }

  /** Tries the pace of one refresh less. */
  private faster(now: number): void {
    this.start(Math.max(0, this.extra - 1));
    this.triedAt = now;
    this.tryAt = now + TRY_MS;
  }
}

/** The frame limit while the page has lost the focus. */
const AWAY_FPS = 30;

/**
 * The frame loop's limit, from the player's own `fps`: lowered to 30 only while the page has lost the focus, so the GPU and its fans rest. Time
 * without input lowers nothing (owner decision): a player who watches the city run keeps the full rate. A frame with nothing new is skipped elsewhere.
 */
export function loopLimit(fps: number, focused: boolean): number {
  if (focused) {
    return fps;
  }
  return fps && fps < AWAY_FPS ? fps : AWAY_FPS;
}
