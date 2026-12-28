// Work that no picture waits for (docs/render/load.md "What comes later"): it runs a little a frame, and only after a frame that was short. So the menu and the
// game stay smooth on a computer that is busy, and the work takes longer there.

/** A frame's work under this long (ms) leaves time for some of it. */
const SHORT_MS = 10;
/** On a computer that has no such frames it goes on this often (ms). */
const LEAST_MS = 400;

let short = false,
  given = false,
  ran = -Infinity;

/** The frame that ends now took this long (ms). */
export function frameTook(ms: number): void {
  short = ms < SHORT_MS;
  given = false;
}

/** May some of it run in this frame? One of those that ask, the first. */
export function spareTime(now = performance.now()): boolean {
  if (given || (!short && now - ran < LEAST_MS)) {
    return false;
  }
  given = true;
  ran = now;
  return true;
}
