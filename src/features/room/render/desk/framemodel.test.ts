import { assert, describe, expect, it } from 'vitest';
import type { GpuSnap } from '@/worker/game/types';
import { FRAME_COLS, FRAME_HOLD, frameColor, frameModel, holdFrame } from './framemodel';

const card = (o: Partial<GpuSnap> = {}): GpuSnap => ({
  slot: 'pcie1',
  lanes: 8,
  banks: 1,
  memBytes: 8192,
  phase: 'idle',
  mask: 0,
  stack: [],
  pc: 0,
  regs: [],
  trace: [],
  launches: 1,
  error: false,
  stats: { instructions: 100, idleLaneSlots: 80, conflictCycles: 3, cycles: 120 },
  frame: [],
  ...o,
});

/** A word of the first rows: every fourth one full, the rest a fifth. */
const brightAt = (i: number): number => (i % 4 === 0 ? 255 : 51);

describe('frameModel', () => {
  it('is null before the first launch', () => {
    const none: GpuSnap[] = []; // (a machine with no card)
    expect(frameModel(none[0])).toBeNull();
    expect(frameModel(card({ frame: [] }))).toBeNull();
  });

  it('fills whole rows of 64 and reads each word as a brightness over 255', () => {
    const frame = Array.from({ length: 256 }, () => 0);
    for (let i = 0; i < 40; i++) {
      frame[i] = brightAt(i);
    }
    const m = frameModel(card({ frame }));
    assert.exists(m);
    expect(m.cols).toBe(FRAME_COLS);
    expect(m.rows).toBe(4); // 256 words: four rows of 64
    expect(m.cells).toHaveLength(256);
    expect(m.cells[0]).toBe(1);
    expect(m.cells[1]).toBeCloseTo(0.2);
    expect(m.cells[100]).toBe(0);
  });

  it('keeps a whole 16:10 picture (64 x 40), even when its last rows are black', () => {
    const frame = Array.from({ length: 64 * 40 }, () => 0);
    frame[0] = 5;
    const m = frameModel(card({ frame }));
    assert.exists(m);
    expect([m.cols, m.rows]).toStrictEqual([64, 40]);
  });

  it('clamps negative and big words into 0..1', () => {
    const frame = Array.from({ length: 256 }, () => 0);
    frame[0] = 0xff_ff_ff_ff;
    frame[1] = 1000;
    const m = frameModel(card({ frame }));
    assert.exists(m);
    expect(m.cells[0]).toBe(0);
    expect(m.cells[1]).toBe(1);
  });

  it('states what the card is doing, and which frame it is', () => {
    const frame = Array.from({ length: 256 }, () => 1);
    expect(frameModel(card({ frame, phase: 'run' }))?.state).toBe('DRAWING');
    expect(frameModel(card({ frame }))?.state).toBe('DONE');
    expect(frameModel(card({ frame, error: true }))?.state).toBe('FAULT');
    expect(frameModel(card({ frame, launches: 3 }))?.seq).toBe(3);
  });
});

describe('frameColor', () => {
  it('runs from dark glass to white', () => {
    expect(frameColor(0)).toBe('#060418');
    expect(frameColor(1)).toBe('#ffffeb');
    expect(frameColor(-3)).toBe(frameColor(0));
    expect(frameColor(7)).toBe(frameColor(1));
  });
});

describe('holdFrame', () => {
  const idle = card({ launches: 1 });
  it('shows nothing before a launch', () => {
    expect(holdFrame({ seq: 0, at: -Infinity }, card({ launches: 0 }), 50).show).toBe(false);
  });
  it('shows while the card works and for the hold after its latest launch, then lets go', () => {
    let h = { seq: 0, at: -Infinity };
    let r = holdFrame(h, card({ launches: 1, phase: 'run' }), 100);
    expect(r.show).toBe(true);
    h = r.hold;
    r = holdFrame(h, idle, 100 + FRAME_HOLD);
    expect(r.show).toBe(true);
    h = r.hold;
    r = holdFrame(h, idle, 100 + FRAME_HOLD + 1);
    expect(r.show).toBe(false);
  });
  it('a new launch restarts the hold, even one that finished between two snapshots', () => {
    let h = { seq: 1, at: 100 };
    const r = holdFrame(h, card({ launches: 2 }), 150);
    expect(r.show).toBe(true);
    h = r.hold;
    expect(holdFrame(h, card({ launches: 2 }), 150 + FRAME_HOLD).show).toBe(true);
  });
});
