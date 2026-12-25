import { describe, expect, it } from 'vitest';
import { CASE_KIND } from '@/features/room/render/shell/casedecor';
import {
  DOOR_LINGER,
  DOOR_SECONDS,
  DOOR_SEES,
  SWING,
  doorAt,
  doorClear,
  doorPose,
  doorWait,
  lingerStep,
  stepDoor,
} from './casedoor';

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
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => doorPose('gamer', i / 100).swing));
    expect(peak).toBeGreaterThan(SWING);
    expect(peak).toBeLessThan(SWING * 1.1);
  });
});

describe('how long a step waits for the panel', () => {
  it('waits until the panel has swung clear, for every kind', () => {
    for (const k of CASE_KIND) {
      const w = doorWait(k);
      expect(w).toBeGreaterThanOrEqual(0.4);
      expect(w).toBeLessThan(1);
      expect(doorPose(k, w).swing).toBeGreaterThanOrEqual(0.75 * SWING - 1e-9);
    }
  });
  it("keeps the share the Full tower's glass door always had, and gives the steel panels longer", () => {
    expect(doorWait('show')).toBe(0.4);
    expect(doorWait('gamer')).toBe(0.4);
    expect(doorWait('matte')).toBeGreaterThan(0.6);
    expect(doorWait('oem')).toBeGreaterThan(doorWait('matte'));
    // (a step on the Mini starts about a second after the click, not at once)
    expect(doorWait('oem') * DOOR_SECONDS.oem).toBeLessThan(1.2);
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
  it('stays in [0, 1] for a negative dt, a NaN dt and a huge dt', () => {
    for (const want of [0, 1] as const) {
      for (const t of [0, 0.5, 1]) {
        for (const dt of [-5, -1e-3, Number.NaN, 1e9, Infinity]) {
          const r = stepDoor(t, want, { dt, seconds: 1 });
          expect(r, `${want} ${t} ${dt}`).toBeGreaterThanOrEqual(0);
          expect(r, `${want} ${t} ${dt}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });
  it('a negative or NaN dt is no step', () => {
    expect(stepDoor(0.4, 1, { dt: -1, seconds: 1 })).toBe(0.4);
    expect(stepDoor(0.4, 0, { dt: Number.NaN, seconds: 1 })).toBe(0.4);
  });
  it('clamps a t already out of range back into [0, 1]', () => {
    expect(stepDoor(2.16, 1, { dt: 0, seconds: 1 })).toBe(1);
    expect(stepDoor(2.16, 0, { dt: -0.5, seconds: 1 })).toBe(1);
    expect(stepDoor(-3, 0, { dt: 0, seconds: 1 })).toBe(0);
    expect(stepDoor(-3, 1, { dt: -0.5, seconds: 1 })).toBe(0);
  });
  it('steps toward the target at the given pace and reaches it', () => {
    expect(stepDoor(0, 1, { dt: 0.25, seconds: 1 })).toBeCloseTo(0.25, 9);
    expect(stepDoor(0.5, 0, { dt: 0.25, seconds: 1 })).toBeCloseTo(0.25, 9);
    expect(stepDoor(0, 1, { dt: 10, seconds: 1 })).toBe(1);
    expect(stepDoor(1, 0, { dt: 10, seconds: 1 })).toBe(0);
  });
  it('keeps a panel open a moment after a move let go of it, and not while it is held', () => {
    expect(lingerStep(DOOR_LINGER, true, 5)).toBe(DOOR_LINGER);
    expect(lingerStep(DOOR_LINGER, false, 0.5)).toBeCloseTo(DOOR_LINGER - 0.5, 9);
    expect(lingerStep(0.2, false, 0.5)).toBe(0);
  });
});
