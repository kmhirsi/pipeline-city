// The parts that do nothing: when one goes to rest on screen, and which of them share one chip. Pure.
import type { PerfReading } from '../../render/perf/types';
import type { PerfItem } from './perfItems';

/** A part keeps its numbers on screen this long after it stopped (ms of real time): a part that works on and off does not flicker. */
const REST_MS = 2000;

/** Holds the last numbers of a part that just stopped. */
export class Settle {
  private readonly last = new Map<string, { reading: PerfReading; at: number }>();

  /** The readings to show. `now`: ms of real time. A PC that is turned off keeps nothing. */
  take(readings: readonly PerfReading[], powered: boolean, now: number): PerfReading[] {
    if (!powered) {
      this.last.clear();
    }
    return readings.map((reading) => {
      if (reading.state === 'active') {
        this.last.set(reading.id, { reading, at: now });
        return reading;
      }
      const was = this.last.get(reading.id);
      return reading.state === 'idle' && was && now - was.at < REST_MS ? was.reading : reading;
    });
  }
}

/** The part shows as a small chip. What slows the PC keeps its name while the name is held. */
export const resting = (it: PerfItem): boolean => (it.state === 'idle' || it.state === 'measuring') && it.why === null;

function together(kind: PerfItem['kind'], own: readonly PerfItem[], lead: PerfItem): PerfItem {
  const idle = own.every((it) => it.state === 'idle');
  return {
    ...lead,
    id: `rest:${kind}`,
    name: `${lead.name.replace(/ \d+$/u, '')}s`,
    caption: idle ? 'They have nothing to do now' : 'Measuring',
    rows: [],
    devices: own.flatMap((it) => it.devices),
    count: own.length,
  };
}

/** The parts of a kind that rest are one item with a count; a part alone stays itself. */
export function grouped(items: readonly PerfItem[]): PerfItem[] {
  const rest = Map.groupBy(
    items.filter((it) => resting(it) && !it.spare),
    (it) => it.kind,
  );
  return items.flatMap((it) => {
    const own = rest.get(it.kind) ?? [];
    if (own.length < 2 || !own.includes(it)) {
      return [it];
    }
    return own[0] === it ? [together(it.kind, own, it)] : [];
  });
}
