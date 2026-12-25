// Keeps the name of the bottleneck on screen long enough to read it, at any game speed. Pure.
import type { Bottleneck } from '../../render/perf/bottleneck';

/** A bottleneck's name stays at least this long (ms of real time). */
const HOLD_MS = 4000;

export class HeldName {
  private shown: Bottleneck | null = null;
  private since = -Infinity;

  /** The bottleneck to show. `now`: ms of real time. A PC that is turned off loses it at once. */
  take(b: Bottleneck | null, powered: boolean, now: number): Bottleneck | null {
    const same = b?.id === this.shown?.id;
    if (!powered || this.shown === null || same || now - this.since >= HOLD_MS) {
      this.since = same ? this.since : now;
      this.shown = powered ? b : null;
    }
    return this.shown;
  }
}
