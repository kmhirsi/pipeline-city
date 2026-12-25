// The last few seconds of a part's counters: what they grew by, and over how much game time.
//
// One base tick is one second of game time at every game speed (hw/clock.ts; the energy model counts the same). The worker posts a snapshot for each tick up
// to 10x and one for about six ticks at 64x, so the window holds steps between snapshots, not a fixed time: 5 seconds at 1x, about 30 at 64x (half a real
// second). A paused game posts the same tick again: the window stays as it is.

/** Steps between snapshots that a window holds, unless it is made longer. */
const WINDOW_STEPS = 5;
/** Most ticks one step may cover (the worker's cap for one snapshot). A longer gap means that nobody read the snapshots, or another game was loaded. */
const MAX_GAP = 128;

interface Sample {
  /** The base tick. */
  tick: number;
  /** Totals that only grow. */
  counts: Readonly<Record<string, number>>;
  /** What was true at the end of the step. */
  flags?: Readonly<Record<string, boolean>>;
}

/** Every total is there in both samples and none went down. A total that appears (a cable goes in) has no past to compare with. */
const grows = (was: Sample, now: Sample): boolean =>
  Object.keys(now.counts).every((k) => k in was.counts) &&
  Object.entries(was.counts).every(([k, v]) => (now.counts[k] ?? -1) >= v);

const follows = (was: Sample, now: Sample): boolean =>
  now.tick >= was.tick && now.tick - was.tick <= MAX_GAP && grows(was, now);

export class CounterWindow {
  private samples: Sample[] = [];
  private mode = '';

  constructor(private readonly steps = WINDOW_STEPS) {}

  /**
   * Take a snapshot's sample. A total that went down (a power-off, a load, a reset) starts a new window, so a rate is never negative. A new `mode` (the machine's
   * phase) drops the older steps: the idle loop runs at twelve times the clock and would drown the program's numbers.
   */
  push(now: Sample, mode = ''): void {
    const last = this.samples.at(-1);
    const fresh = !last || !follows(last, now);
    if (fresh) {
      this.samples = [];
    } else if (now.tick === last.tick) {
      this.samples.pop();
    } else if (mode !== this.mode) {
      this.samples = [last];
    }
    this.mode = mode;
    this.samples.push(now);
    if (this.samples.length > this.steps + 1) {
      this.samples.shift();
    }
  }

  /** Forget everything: the part has no counters now. */
  clear(): void {
    this.samples = [];
  }

  /** Game seconds in the window; 0 until there are two samples. */
  get seconds(): number {
    return (this.samples.at(-1)?.tick ?? 0) - (this.samples[0]?.tick ?? 0);
  }

  /** What a total grew by. */
  grew(key: string): number {
    return (this.samples.at(-1)?.counts[key] ?? 0) - (this.samples[0]?.counts[key] ?? 0);
  }

  /** What a total grew by in a second of game time. */
  rate(key: string): number {
    return this.seconds > 0 ? this.grew(key) / this.seconds : 0;
  }

  /** The share of the window's time in which a flag was up, 0 to 1. */
  share(flag: string): number {
    let up = 0;
    for (const [k, s] of this.samples.entries()) {
      const before = this.samples[k - 1];
      up += before && s.flags?.[flag] === true ? s.tick - before.tick : 0;
    }
    return this.seconds > 0 ? up / this.seconds : 0;
  }
}
