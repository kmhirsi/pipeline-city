// The screen's own frame time, read from the page's ticks (`FrameGate` steps by it).

/** Ticks for one reading. */
const GAPS = 32;
/** So many slower readings in a row are another screen (some 20 s). */
const SLOWER = 60;
/** A longer gap (ms) is a page that was away. */
const AWAY_MS = 50;

export class Refresh {
  /** The time of one refresh. 0: not known yet. */
  ms = 0;
  private readonly gaps: number[] = [];
  private at = 0;
  private prev = -Infinity;
  private slower = 0;

  tick(now: number): void {
    const gap = now - this.prev;
    this.prev = now;
    if (gap <= 0 || gap > AWAY_MS) {
      return;
    }
    this.gaps[this.at % GAPS] = gap;
    this.at += 1;
    if (this.at % GAPS === 0) {
      this.read(this.gaps.toSorted((a, b) => a - b)[Math.floor(GAPS * 0.2)] ?? 0);
    }
  }

  /** A busy page skips refreshes, so a slower reading counts only when it stays (another screen). */
  private read(ms: number): void {
    this.slower = this.ms > 0 && ms > this.ms * 1.2 ? this.slower + 1 : 0;
    if (this.ms === 0 || ms < this.ms || this.slower >= SLOWER) {
      this.ms = ms;
      this.slower = 0;
    }
  }
}
