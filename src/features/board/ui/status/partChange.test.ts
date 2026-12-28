import { describe, expect, it } from 'vitest';
import { dev, snap } from '@/core/ui/testdata';
import type { Snapshot } from '@/worker/game/game';
import { changeWords, ChangeTracker } from './partChange';

type Log = NonNullable<Snapshot['jobLog']>;

/** One program ends every `every` ticks, up to this tick. */
const log = (until: number, every: number): Log =>
  Array.from({ length: Math.min(60, Math.floor(until / every)) }, (_, i) => ({
    id: i,
    type: 'log',
    scale: 1,
    outcome: 'done',
    arrival: 0,
    start: 0,
    finish: until - i * every,
    end: until - i * every,
    deadline: 9999,
    payout: 1,
    late: false,
    attempts: 1,
    os: 0,
  }));

interface Now {
  every: number;
  ram: string;
  watts: number;
  on?: boolean;
  isIdle?: boolean;
}

const phaseOf = ({ on = true, isIdle = false }: Now): Snapshot['phase'] => {
  if (!on) {
    return 'off';
  }
  return isIdle ? 'idle-os' : 'running-os';
};

const at = (tick: number, now: Now): Snapshot => {
  const { every, ram, watts, on = true } = now;
  return snap({
    baseTick: tick,
    powered: on,
    phase: phaseOf(now),
    jobLog: log(tick, every),
    energy: { wallW: on ? watts : 0, wh: 0 },
    devices: [
      dev({ slot: 'cpu0', tempC: watts / 2 }),
      dev({ id: 'r', slot: 'dimm0', kind: 'ram', spec: ram, name: ram, tempC: 30 }),
    ],
  });
};

/** Runs the tracker from one tick to another, a snapshot every 7 ticks. */
function run(t: ChangeTracker, [from, to]: readonly [number, number], now: Now): void {
  for (let tick = from; tick < to; tick += 7) {
    t.feed(at(tick, now), 1);
  }
}

const SLOW: Now = { every: 12, ram: 'Slow', watts: 100 },
  FAST: Now = { every: 6, ram: 'Fast', watts: 120 };

const off = (now: Now): Now => ({ ...now, on: false });

describe('what a change of parts did', () => {
  it('holds the minute before the change against a whole minute after it', () => {
    const t = new ChangeTracker();
    run(t, [1000, 1100], SLOW);
    expect(t.change).toBeNull();
    run(t, [1100, 1200], off(SLOW));
    run(t, [1200, 1250], off(FAST));
    expect(t.change).toMatchObject({ what: 'Slow → Fast', before: { rate: 5, watts: 100, hotC: 50 }, after: null });
    run(t, [1250, 1300], FAST);
    expect(t.change?.after).toBeNull();
    run(t, [1300, 1330], FAST);
    expect(t.change?.after).toMatchObject({ rate: 10, watts: 120, hotC: 60 });
    t.clear();
    run(t, [1330, 1500], FAST);
    expect(t.change).toBeNull();
  });

  it('says nothing when the part goes back, or when the machine never worked before', () => {
    const t = new ChangeTracker();
    run(t, [0, 50], off(SLOW));
    run(t, [50, 60], off(FAST));
    expect(t.change).toBeNull();
    run(t, [1000, 1100], FAST);
    run(t, [1100, 1110], off(SLOW));
    expect(t.change).not.toBeNull();
    run(t, [1110, 1120], off(FAST));
    expect(t.change).toBeNull();
  });

  it('blames no part for an empty line: fewer programs count when it is as busy as before', () => {
    const t = new ChangeTracker(),
      thin: Now = { ...FAST, every: 30, isIdle: true };
    run(t, [1000, 1100], SLOW);
    run(t, [1100, 1110], off(FAST));
    run(t, [1110, 1250], thin);
    expect(t.change).toMatchObject({ after: null });
    run(t, [1250, 1330], { ...thin, isIdle: false });
    expect(t.change?.after).toMatchObject({ rate: 2 });
  });

  it('gives up when no program comes after the change', () => {
    const t = new ChangeTracker(),
      idle: Now = { ...FAST, every: 9000 };
    run(t, [1000, 1100], SLOW);
    run(t, [1100, 1110], off(FAST));
    run(t, [1200, 1400], idle);
    expect(t.change).not.toBeNull();
    run(t, [1400, 1600], idle);
    expect(t.change).toBeNull();
  });
});

const parts = (...names: string[]): Map<string, string> => new Map(names.map((n, i) => [`s${i}`, n]));

describe('the words for a change', () => {
  it('names one or two things, and counts more', () => {
    expect(changeWords(parts('A', 'A'), parts('B', 'B'))).toBe('2 x A → B');
    expect(changeWords(parts('A'), parts('A', 'Fan'))).toBe('Fan added');
    expect(changeWords(parts('A', 'Fan'), parts('A'))).toBe('Fan out');
    expect(changeWords(parts('A', 'B', 'C'), parts('D', 'E', 'F'))).toBe('3 parts changed');
  });
});
