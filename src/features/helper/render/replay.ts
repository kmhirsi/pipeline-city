// The slow-motion replay of what a module did since the last look (HELPER.md "What you see"): an access or an operation takes a few cycles, far less than a
// frame of the game, so the newest ones play again, one after the other, at a speed a player can follow.

export interface Step {
  seq: number;
}

/** The most steps that wait for their replay: under load the view shows a sample, always the newest. */
const QUEUE = 2;

export class Replay<S extends Step> {
  private seen = -1;
  private queue: S[] = [];
  private cur: S | null = null;
  private ms = 0;

  constructor(private readonly length: (s: S) => number) {}

  /** The newest log, oldest first; null: no module. The first sight of a module replays nothing. */
  feed(log: readonly S[] | null): void {
    if (!log) {
      this.seen = -1;
      this.queue = [];
      this.cur = null;
      return;
    }
    const top = log.at(-1)?.seq ?? 0;
    // (a reset starts the count again)
    if (this.seen > top) {
      this.seen = 0;
    }
    if (this.seen >= 0) {
      this.queue.push(...log.filter((s) => s.seq > this.seen));
      this.queue = this.queue.slice(-QUEUE);
    }
    this.seen = top;
  }

  advance(ms: number): void {
    if (!this.cur) {
      this.cur = this.queue.shift() ?? null;
      this.ms = 0;
      return;
    }
    this.ms += ms;
    if (this.ms >= this.length(this.cur)) {
      this.cur = this.queue.shift() ?? null;
      this.ms = 0;
    }
  }

  /** The step on show and how far through it is (0..1), or null at rest. */
  get now(): { step: S; t: number } | null {
    return this.cur ? { step: this.cur, t: Math.min(1, this.ms / this.length(this.cur)) } : null;
  }
}

/** The phase of a step `t` through: the last one of `cuts` that has started, and how far through that phase it is. */
export function phaseAt<P extends string>(
  t: number,
  cuts: readonly [readonly [P, number], ...(readonly [P, number])[]],
): { phase: P; k: number } {
  let i = 0;
  while (i + 1 < cuts.length && t >= (cuts[i + 1]?.[1] ?? 1)) {
    i++;
  }
  const [phase, from] = cuts[i] ?? cuts[0],
    to = cuts[i + 1]?.[1] ?? 1;
  return { phase, k: Math.min(1, Math.max(0, (t - from) / (to - from))) };
}
