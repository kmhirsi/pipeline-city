// What a change of parts did: the last minute of work before it against a minute of work after it (docs/UI.md "Status overlay"). Pure: it reads snapshots.
import { programRate } from '@/features/jobs/ui/programRate';
import type { Snapshot } from '@/worker/game/game';
import { BOARD_TIERS, CASE_TIERS } from '../../sim/specs';

/** The minute that both sides are measured over, in base ticks: the one that "programs per minute" counts. */
const MINUTE = 60;
/** A machine that runs this long after a change with no program done gets no result. */
const GIVE_UP = 5 * MINUTE;
/** As busy as before: this share of it, or more. */
const AS_BUSY = 0.9;

export interface Measure {
  /** Programs that finished in the minute. */
  rate: number;
  /** The share of the minute that it was at work. */
  busy: number;
  /** What it took from the wall, on average (W), and its hottest part at the worst moment (°C). */
  watts: number;
  hotC: number;
}

export interface PartChange {
  /** "SDRAM 16K → DDR3 64K". */
  what: string;
  before: Measure;
  /** Null while the minute after it runs. */
  after: Measure | null;
}

type Parts = ReadonlyMap<string, string>;

type Seen = Pick<
  Snapshot,
  'baseTick' | 'jobLog' | 'devices' | 'boardTier' | 'caseTier' | 'energy' | 'powered' | 'phase'
>;

/** The machine can take work: it neither starts nor stands still. */
const DOWN: ReadonlySet<Snapshot['phase']> = new Set(['off', 'posting', 'mounting', 'booting-os', 'halted', 'error']);

const plainName = (name: string): string => name.split(' (')[0] ?? name;

const partsOf = ({ devices, boardTier, caseTier }: Seen): Parts =>
  new Map([
    ['case', CASE_TIERS[caseTier]?.name ?? 'Case'],
    ['board', `${BOARD_TIERS[boardTier]?.name ?? ''} board`],
    ...devices.map((d) => [d.slot, plainName(d.name)] as const),
  ]);

const same = (a: Parts, b: Parts): boolean => a.size === b.size && [...a].every(([slot, name]) => b.get(slot) === name);

/** "2 x DDR4 64K" for equal lines. */
function counted(lines: readonly string[]): string[] {
  return [...new Set(lines)].map((line) => {
    const n = lines.filter((l) => l === line).length;
    return n > 1 ? `${n} x ${line}` : line;
  });
}

/** What is different, in a few words: a swap, a part more, a part less, or only how many. */
export function changeWords(from: Parts, to: Parts): string {
  const swapped = [...from].flatMap(([slot, was]) => {
      const now = to.get(slot);
      return now !== undefined && now !== was ? [`${was} → ${now}`] : [];
    }),
    added = [...to].filter(([slot]) => !from.has(slot)).map(([, name]) => `${name} added`),
    gone = [...from].filter(([slot]) => !to.has(slot)).map(([, name]) => `${name} out`),
    all = counted([...swapped, ...added, ...gone]);
  return all.length > 2 ? `${swapped.length + added.length + gone.length} parts changed` : all.join(', ');
}

/** Does the minute after a change speak of the parts? With fewer programs it does only when the machine had as much to do: right after a start the line is empty. */
const tells = (before: Measure, after: Measure): boolean =>
  after.rate >= before.rate || after.busy >= before.busy * AS_BUSY;

interface Sample {
  tick: number;
  busy: boolean;
  watts: number;
  hotC: number;
}

/** Follows one machine. Feed it every snapshot of that machine; `change` is what to show, or null. */
export class ChangeTracker {
  change: PartChange | null = null;
  private parts: Parts | null = null;
  /** The tick from which it works without a stop, the minute that ends now, and the last whole one with programs in it. */
  private since = 0;
  private samples: Sample[] = [];
  private base: Measure | null = null;
  /** The parts that `change.before` was measured with. */
  private from: Parts | null = null;

  feed(s: Seen, machine: number): void {
    const now = partsOf(s);
    if (this.parts && !same(this.parts, now)) {
      this.changed(this.parts, now);
    }
    this.parts = now;
    this.sample(s);
    const measure = this.minute(s, machine),
      waits = this.change?.after === null ? this.change : null;
    if (!measure || (waits && !tells(waits.before, measure))) {
      // (no client comes: there is nothing to measure)
      if (this.samples.length > 0 && s.baseTick - this.since > GIVE_UP) {
        this.clear();
      }
      return;
    }
    this.base = measure;
    if (waits) {
      this.change = { ...waits, after: measure };
      this.from = null;
    }
  }

  /** The player has seen it. */
  clear(): void {
    this.change = null;
    this.from = null;
  }

  private changed(was: Parts, now: Parts): void {
    this.samples = [];
    // (several parts in one go are one change, against the machine as it worked last)
    const from = this.from ?? was;
    const before = this.change?.after === null ? this.change.before : this.base;
    if (!before || same(from, now)) {
      this.clear();
      return;
    }
    this.from = from;
    this.change = { what: changeWords(from, now), before, after: null };
  }

  private sample(s: Seen): void {
    if (!s.powered || DOWN.has(s.phase)) {
      this.samples = [];
      return;
    }
    if (this.samples.length === 0) {
      this.since = s.baseTick;
    }
    if (this.samples.at(-1)?.tick === s.baseTick) {
      return;
    }
    const hotC = Math.max(0, ...s.devices.map((d) => d.tempC));
    this.samples.push({ tick: s.baseTick, busy: s.phase !== 'idle-os', watts: s.energy.wallW, hotC });
    this.samples = this.samples.filter((x) => x.tick >= s.baseTick - MINUTE);
  }

  /** The minute that ends now, or null while it is not whole or no program finished in it. */
  private minute(s: Seen, machine: number): Measure | null {
    if (this.samples.length === 0 || s.baseTick - this.since < MINUTE) {
      return null;
    }
    const rate = programRate(s, machine).count;
    if (rate === 0) {
      return null;
    }
    let sum = 0;
    for (const { watts } of this.samples) {
      sum += watts;
    }
    return {
      rate,
      busy: this.samples.filter((x) => x.busy).length / this.samples.length,
      watts: Math.round(sum / this.samples.length),
      hotC: Math.round(Math.max(...this.samples.map((x) => x.hotC))),
    };
  }
}
