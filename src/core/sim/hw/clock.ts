// Clock scheduler. Base tick = 1 s of game time at 1x, split into SUBTICKS_PER_BASE integer sub-ticks.
// A domain's rate is mul/div domain ticks per base tick. Its phase is an integer accumulator:
// each sub-tick adds `mul`, and a domain tick fires whenever phase reaches div * subticksPerBase.
// No floats, so runs are exactly reproducible. Domains fire in registration order within a sub-tick.
//
// A domain with nothing to do rests (`DomainWork.resting`): its ticks are counted, not fired, so an idle card costs nothing. The count is made up when the
// domain wakes (`wake`) and at the end of each `advance`, and it is exactly what the ticks one by one would give.

const SUBTICKS_PER_BASE = 1000;

export interface Rate {
  /** Domain ticks per base tick = mul / div (non-negative mul, positive div, both integers). */
  mul: number;
  div: number;
}

interface Pending {
  due: number; // domain tick number
  seq: number;
  fn: () => void;
}

/** What a domain does. */
export interface DomainWork {
  onTick: (tick: number) => void;
  /** Whether a tick would change nothing but the count now. The answer holds until `wake` is called or the current `advance` ends. */
  resting?: () => boolean;
  /** Told how many ticks went by without `onTick` while the domain rested. */
  onSkipped?: (ticks: number) => void;
}

interface Domain {
  /** Its place in the registration order. */
  index: number;
  rate: Rate;
  work: DomainWork;
  /** Not in the list of the domains that are stepped; `since` is the last sub-tick that is in its phase and its count. */
  rests: boolean;
  since: number;
  phase: number; // in units of 1/(div * subticksPerBase) of a domain tick
  ticks: number; // domain ticks fired so far
  pending: Pending[];
}

function checkRate(r: Rate): void {
  if (!Number.isInteger(r.mul) || !Number.isInteger(r.div) || r.mul < 0 || r.div < 1) {
    throw new RangeError(`bad rate ${r.mul}/${r.div}`);
  }
}

const canRest = (d: Domain): boolean => d.pending.length === 0 && d.work.resting?.() === true;

export class ClockScheduler {
  private readonly domains = new Map<string, Domain>();
  private readonly order: Domain[] = [];
  /** The domains that do not rest, in registration order, and the place in it of the one that is stepped now (-1 outside `advance`). */
  private awake: Domain[] = [];
  private at = -1;
  private seq = 0;
  /** The last sub-tick of the current `advance`. */
  private end = 0;
  /** Total sub-ticks advanced. */
  subTicks = 0;

  constructor(readonly subticksPerBase = SUBTICKS_PER_BASE) {}

  get baseTicks(): number {
    return Math.floor(this.subTicks / this.subticksPerBase);
  }

  addDomain(name: string, rate: Rate, work: DomainWork | DomainWork['onTick']): void {
    if (this.domains.has(name)) {
      throw new Error(`domain '${name}' exists`);
    }
    checkRate(rate);
    const d: Domain = {
      index: this.order.length,
      rate: { ...rate },
      work: typeof work === 'function' ? { onTick: work } : work,
      rests: true,
      since: this.subTicks,
      phase: 0,
      ticks: 0,
      pending: [],
    };
    this.domains.set(name, d);
    this.order.push(d);
  }

  private get(name: string): Domain {
    const d = this.domains.get(name);
    if (!d) {
      throw new Error(`unknown domain '${name}'`);
    }
    return d;
  }

  hasDomain(name: string): boolean {
    return this.domains.has(name);
  }

  getRate(name: string): Rate {
    return { ...this.get(name).rate };
  }

  /** Change a rate at runtime. A partial phase is rescaled to the new divider (floored, deterministic). */
  setRate(name: string, rate: Rate): void {
    const d = this.get(name);
    if (rate.mul === d.rate.mul && rate.div === d.rate.div) {
      return;
    }
    checkRate(rate);
    this.catchUp(d);
    if (rate.div !== d.rate.div) {
      d.phase = Math.floor((d.phase * rate.div) / d.rate.div);
    }
    d.rate = { ...rate };
  }

  /** Domain ticks fired so far. */
  ticks(name: string): number {
    const d = this.get(name);
    this.catchUp(d);
    return d.ticks;
  }

  /** The ticks that a domain has still to come in the current `advance`, if no other domain has anything to do in it; else 0. */
  alone(name: string): number {
    const d = this.get(name);
    if (this.at < 0 || this.awake.length !== 1 || this.awake[0] !== d || d.pending.length > 0) {
      return 0;
    }
    return Math.floor((d.phase + d.rate.mul * (this.end - this.subTicks)) / (d.rate.div * this.subticksPerBase));
  }

  /** From inside a tick of a domain with `n` ticks or more to come `alone`: those are counted and not fired, and the clock stands in the last of them. */
  skip(name: string, n: number): void {
    const d = this.get(name),
      ahead = n * d.rate.div * this.subticksPerBase;
    if (d.phase < ahead) {
      const steps = Math.ceil((ahead - d.phase) / d.rate.mul);
      this.subTicks += steps;
      d.phase += steps * d.rate.mul;
    }
    d.phase -= ahead;
    d.ticks += n;
  }

  /** The state of a domain changed from outside its own tick (a write to its device): it may have work, so it is stepped again. */
  wake(name: string): void {
    const d = this.domains.get(name);
    if (d?.rests === true && this.at >= 0) {
      this.catchUp(d);
      this.rouse(d);
    }
  }

  /** Put a domain in the list of those that are stepped. */
  private rouse(d: Domain): void {
    d.rests = false;
    const next = this.awake.findIndex((x) => x.index > d.index);
    const place = next === -1 ? this.awake.length : next;
    this.awake.splice(place, 0, d);
    if (place <= this.at) {
      this.at++; // its turn in this sub-tick is over
    }
  }

  /** Count the ticks a resting domain has had: up to this sub-tick, or up to the one before it if its turn in this one is still to come. */
  private catchUp(d: Domain): void {
    if (!d.rests) {
      return;
    }
    const now = this.awake[this.at];
    const until = now !== undefined && d.index > now.index ? this.subTicks - 1 : this.subTicks;
    const threshold = d.rate.div * this.subticksPerBase;
    const phase = d.phase + d.rate.mul * (until - d.since);
    const n = Math.floor(phase / threshold);
    d.since = until;
    d.phase = phase - n * threshold;
    d.ticks += n;
    if (n > 0) {
      d.work.onSkipped?.(n);
    }
  }

  /**
   * Cross-domain transfer: run `fn` on the destination domain's Nth upcoming tick (N = delayTicks, min 1),
   * just before that tick's onTick. Latency is counted in destination ticks, so it scales with that clock.
   */
  schedule(dest: string, delayTicks: number, fn: () => void): void {
    const d = this.get(dest);
    this.wake(dest);
    d.pending.push({ due: d.ticks + Math.max(1, delayTicks), seq: this.seq++, fn });
    d.pending.sort((a, b) => a.due - b.due || a.seq - b.seq);
  }

  advance(subTicks: number): void {
    // Anything can have changed since the last call: every domain is asked again.
    for (const d of this.order) {
      d.rests = canRest(d);
      d.since = this.subTicks;
    }
    this.awake = this.order.filter((d) => !d.rests);
    this.end = this.subTicks + subTicks;
    try {
      while (this.subTicks < this.end) {
        this.subTicks++;
        for (this.at = 0; this.at < this.awake.length; this.at++) {
          this.stepDomain(this.awake[this.at]);
        }
      }
    } finally {
      this.at = -1;
      for (const d of this.order) {
        this.catchUp(d);
      }
    }
  }

  /** One sub-tick of a domain: its phase moves on, it fires as often as the phase says, and it goes to rest if it has nothing more to do. */
  private stepDomain(d: Domain | undefined): void {
    if (d === undefined) {
      return;
    }
    d.phase += d.rate.mul;
    const threshold = d.rate.div * this.subticksPerBase;
    if (d.phase < threshold) {
      return;
    }
    while (d.phase >= threshold) {
      d.phase -= threshold;
      fire(d);
    }
    if (canRest(d)) {
      d.rests = true;
      d.since = this.subTicks;
      this.awake.splice(this.at--, 1);
    }
  }

  advanceBaseTick(): void {
    this.advance(this.subticksPerBase);
  }
}

function fire(d: Domain): void {
  d.ticks++;
  for (let [next] = d.pending; next && next.due <= d.ticks; [next] = d.pending) {
    d.pending.shift();
    next.fn();
  }
  d.work.onTick(d.ticks);
}
