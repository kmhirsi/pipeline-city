import { describe, expect, it } from 'vitest';
import { Replay, phaseAt } from './replay';

const step = (seq: number): { seq: number } => ({ seq });

describe('the replay of the last steps', () => {
  it('shows one step for its length, then the newest that came', () => {
    const r = new Replay<{ seq: number }>(() => 100);
    r.feed([step(1)]);
    expect(r.now).toBeNull(); // (the first sight of a module replays nothing)
    r.feed([step(1), step(2)]);
    r.advance(0);
    expect(r.now?.step.seq).toBe(2);
    r.feed([step(1), step(2), step(3), step(4)]);
    r.advance(50);
    expect(r.now?.step.seq).toBe(2);
    r.advance(60);
    expect(r.now?.step.seq).toBeGreaterThan(2);
  });

  it('is at rest with nothing to show, and after its machine is gone', () => {
    const r = new Replay<{ seq: number }>(() => 100);
    expect(r.now).toBeNull();
    r.feed([step(1)]);
    r.advance(0);
    r.feed(null);
    r.advance(500);
    expect(r.now).toBeNull();
  });

  it('finds the phase a step has reached', () => {
    const cuts = [
      ['in', 0],
      ['work', 0.5],
    ] as const;
    expect(phaseAt<'in' | 'work'>(0.25, cuts)).toStrictEqual({ phase: 'in', k: 0.5 });
    expect(phaseAt<'in' | 'work'>(0.75, cuts)).toStrictEqual({ phase: 'work', k: 0.5 });
  });
});
