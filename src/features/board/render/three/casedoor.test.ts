import { describe, expect, it } from 'vitest';
import { CASE_KIND } from '@/features/room/render/shell/casedecor';
import type * as casedecorTypes from '@/features/room/render/shell/casedecor';
import {
  DOOR_LINGER,
  DOOR_SECONDS,
  DOOR_SEES,
  SWING,
  doorAt,
  doorAtRest,
  doorClear,
  doorPose,
  doorSwings,
  doorTouches,
  doorWait,
  doorWaitSeconds,
  lingerStep,
  stepDoor,
} from './casedoor';
import type * as casedoorTypes from './casedoor';

type CaseKind = casedecorTypes.CaseKind;
type DoorSwing = casedoorTypes.DoorSwing;

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

describe('the side panel opening', () => {
  it('starts shut and ends swung out past square, for every kind', () => {
    for (const k of CASE_KIND) {
      expect(doorPose(k, 0)).toStrictEqual({ slide: 0, out: 0, swing: 0, screws: 0 });
      const p = doorPose(k, 1);
      expect(p.swing).toBeCloseTo(SWING, 5);
      expect(p.swing).toBeGreaterThan(Math.PI / 2);
      expect(DOOR_SECONDS[k]).toBeGreaterThan(0.5);
    }
  });

  it("undoes the Mini's thumbscrews and slides its panel back before it swings", () => {
    const early = doorPose('oem', 0.3),
      mid = doorPose('oem', 0.36);
    expect(early.screws).toBe(1);
    expect(early.swing).toBe(0);
    expect(mid.slide).toBeGreaterThan(200);
    expect(mid.swing).toBe(0);
  });

  it("pops the Micro's panel off its latches first, and lets the Mid's glass overshoot a little", () => {
    expect(doorPose('matte', 0.1).out).toBeGreaterThan(30);
    expect(doorPose('matte', 0.1).swing).toBe(0);
    const swings = ways('gamer', 1).map((d) => doorPose('gamer', d.t).swing),
      peak = Math.max(...swings);
    expect(peak).toBeGreaterThan(SWING);
    const over = ((peak - SWING) * 180) / Math.PI;
    expect(over).toBeLessThanOrEqual(3);
  });
});

/** The time of a drawn frame (s). */
const FRAME = 1 / 60;

/** A panel's states frame by frame to `want`, from `from` (at rest the other way) until it rests. */
function ways(kind: CaseKind, want: 0 | 1, from?: DoorSwing): DoorSwing[] {
  const out = [from ?? (want === 1 ? doorAtRest() : { ...doorAtRest(), t: 1, to: 1 as const })];
  while (out.length === 1 || must(out.at(-1)).u < 1) {
    const last = must(out.at(-1));
    out.push(stepDoor(last, want, { dt: FRAME, kind }));
  }
  return out;
}

/** The speeds between the states (a second). */
const speeds = (d: DoorSwing[]): number[] => d.slice(1).map((x, i) => (x.t - must(d[i]).t) / FRAME);

/** The speeds of a panel's whole way to `want`. */
const waySpeeds = (kind: CaseKind, want: 0 | 1): number[] => speeds(ways(kind, want));

/** The last state of a way. */
const lastOf = (d: DoorSwing[]): DoorSwing => must(d.at(-1));

/** A panel halfway through its time on the way open. */
const half = (kind: CaseKind): DoorSwing => stepDoor(doorAtRest(), 1, { dt: DOOR_SECONDS[kind] * 0.5, kind });

/** How far open the panel is `s` seconds after it starts to open. */
const openAfter = (kind: CaseKind, s: number): number => stepDoor(doorAtRest(), 1, { dt: s, kind }).t;

/** The largest change of speed between two frames, as a share of the top speed. */
function kink(d: DoorSwing[]): number {
  const v = speeds(d);
  const top = Math.max(...v.map((x) => Math.abs(x)));
  return Math.max(...v.slice(1).map((x, i) => Math.abs(x - must(v[i])))) / top;
}

describe('how long a step waits for the panel', () => {
  it('waits until the panel has swung clear, for every kind', () => {
    for (const k of CASE_KIND) {
      const w = doorWait(k);
      expect(w).toBeGreaterThanOrEqual(0.4);
      expect(w).toBeLessThan(1);
      expect(doorPose(k, w).swing).toBeGreaterThanOrEqual(0.75 * SWING - 1e-9);
    }
  });
  it('gives the steel panels longer than the glass doors', () => {
    expect(doorWait('show')).toBe(0.75);
    expect(doorWait('gamer')).toBe(0.75);
    expect(doorWait('oem')).toBeGreaterThan(doorWait('matte'));
    // (a step on the Mini starts about a second after the click, not at once)
    expect(doorWaitSeconds('oem')).toBeLessThan(1.2);
    expect(doorWaitSeconds('oem')).toBeGreaterThan(doorWaitSeconds('show'));
    expect(doorWaitSeconds('gamer')).toBeLessThan(0.6);
  });
  it.each(CASE_KIND)('is clear when the wait is over, and not long before (%s)', (k) => {
    const wait = doorWaitSeconds(k),
      after = openAfter(k, wait),
      before = openAfter(k, wait - 0.05);
    expect(doorClear(k, after)).toBe(true);
    expect(doorClear(k, before)).toBe(false);
  });
  it('says when a panel is clear of the inside: swung as far as a step waits for, or no panel at all', () => {
    for (const k of CASE_KIND) {
      expect(doorClear(k, 0)).toBe(false);
      expect(doorClear(k, doorWait(k) - 0.05)).toBe(false);
      expect(doorClear(k, doorWait(k))).toBe(true);
      expect(doorClear(k, 1)).toBe(true);
      expect(doorClear(k, null)).toBe(true);
    }
    expect(doorAt(0.3, 0, false)).toBe(false);
    expect(doorAt(0.005, 0, false)).toBe(true);
  });
  it('says which panels hide the inside when they are shut', () => {
    expect(DOOR_SEES).toStrictEqual({ oem: false, matte: false, gamer: true, show: true });
  });
});

describe('stepDoor', () => {
  it.each(CASE_KIND)('takes no step for a negative or NaN dt, and ends at the target for a huge one (%s)', (kind) => {
    const d = half(kind);
    for (const want of [0, 1] as const) {
      expect(stepDoor(d, want, { dt: -5, kind }).t).toBeCloseTo(d.t, 9);
      expect(stepDoor(d, want, { dt: Number.NaN, kind }).t).toBeCloseTo(d.t, 9);
      expect(stepDoor(d, want, { dt: 1e9, kind }).t).toBe(want);
      expect(stepDoor(d, want, { dt: Infinity, kind }).t).toBe(want);
    }
  });
  it.each(CASE_KIND)('takes its full time each way, rests there, and never goes into the case (%s)', (kind) => {
    for (const [want, back] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const d = ways(kind, want),
        end = lastOf(d),
        places = d.map((x) => x.t);
      expect((d.length - 1) * FRAME).toBeCloseTo(DOOR_SECONDS[kind], 1);
      expect(Math.min(...places)).toBe(0);
      expect(doorSwings(end, want)).toBe(false);
      expect(doorSwings(end, back)).toBe(true);
    }
  });
  it.each(['gamer', 'show'] as const)('starts and stops a glass door gently, open and shut (%s)', (kind) => {
    for (const want of [0, 1] as const) {
      const v = speeds(ways(kind, want)).map((x) => Math.abs(x));
      const top = Math.max(...v);
      expect(must(v[0]) / top).toBeLessThan(0.2);
      expect(must(v.at(-1)) / top).toBeLessThan(0.05);
      expect(kink(ways(kind, want))).toBeLessThan(0.2);
    }
  });
  it('shuts with no overshoot, and overshoots only on the way open', () => {
    expect(Math.min(...waySpeeds('show', 1))).toBeGreaterThanOrEqual(0);
    expect(Math.min(...waySpeeds('gamer', 1))).toBeLessThan(0);
    expect(Math.max(...waySpeeds('gamer', 0))).toBeLessThanOrEqual(0);
  });
  it.each(CASE_KIND)('turns round halfway with no jump of place or speed (%s)', (kind) => {
    const before = ways(kind, 1).slice(0, 25),
      back = ways(kind, 0, lastOf(before)),
      all = [...before, ...back.slice(1)];
    // (from full speed one way to the other takes several frames: a turn in one frame would be 1 or more)
    expect(kink(all)).toBeLessThan(0.45);
    expect(lastOf(all).t).toBe(0);
  });
  it('keeps a panel open a moment after a move let go of it, and not while it is held', () => {
    expect(lingerStep(DOOR_LINGER, true, 5)).toBe(DOOR_LINGER);
    expect(lingerStep(DOOR_LINGER, false, 0.5)).toBeCloseTo(DOOR_LINGER - 0.5, 9);
    expect(lingerStep(0.2, false, 0.5)).toBe(0);
  });
});

/** Every touch of a panel that opens, then shuts, in steps of `dt` seconds. */
const touchesOf = (kind: CaseKind, dt: number): string[] => {
  let d: DoorSwing = doorAtRest();
  const all: string[] = [];
  for (const want of [1, 0] as const) {
    for (let t = 0; t < 2; t += dt) {
      const next = stepDoor(d, want, { dt, kind });
      all.push(...doorTouches(kind, d.t, next.t));
      d = next;
    }
  }
  return all;
};

describe('what a side panel touches', () => {
  it.each([1 / 144, 1 / 60, 1 / 20])('is heard once each way (a frame of %f s)', (dt) => {
    for (const kind of ['matte', 'gamer', 'show'] as const) {
      expect(touchesOf(kind, dt), `kind ${kind}`).toStrictEqual(['free', 'off', 'home']);
    }
    expect(touchesOf('oem', dt)).toStrictEqual(['free', 'off', 'home', 'fix']);
  });

  it('is nothing for a panel at rest', () => {
    expect(doorTouches('oem', 0, 0)).toStrictEqual([]);
    expect(doorTouches('oem', 1, 1)).toStrictEqual([]);
  });
});
