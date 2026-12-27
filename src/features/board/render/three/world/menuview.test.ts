// The one move of the eye from the menu into the game (`menuview.ts`): where it goes, how far it is, and what ends it.
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { sweep, sweepAt, sweepStep } from './menuview';
import type { OrbitView, Scope } from './types';

const view = (x: number): OrbitView => ({ x, y: 0, z: 0, yaw: 0, pitch: 0, fov: 30, height: 1000 });
const isScope = (x: unknown): x is Scope => typeof x === 'object' && x !== null && 'cam' in x;

/** The eye has just left the menu for `goal`. */
function leaves(goal: OrbitView, atOverview: boolean): Scope {
  const s: unknown = { cam: { menu: false, flying: true, atOverview, goal, hand: 0 } };
  assert(isScope(s));
  sweep(view(0));
  return s;
}

/** The view after `n` frames of the move. */
function after(s: Scope, n: number): OrbitView | null {
  let v: OrbitView | null = null;
  for (let i = 0; i < n; i++) {
    v = sweepStep(s, 1 / 60);
  }
  return v;
}

describe('the move from the menu into the game', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });

  it('starts far, comes near, and ends at its goal', () => {
    const s = leaves(view(100), true);
    expect(after(s, 1)?.x).toBeLessThan(1);
    expect(sweepAt()).toBe('far');
    after(s, 90);
    expect(sweepAt()).toBe('near');
    expect(after(s, 66)?.x).toBeCloseTo(100);
    expect(sweepAt()).toBeNull();
  });

  it('goes on while the overview fits itself to the HUD that comes in', () => {
    const s = leaves(view(100), true);
    after(s, 60);
    s.cam.goal = view(110);
    expect(after(s, 1)).not.toBeNull();
  });

  it.each([
    ['the hand takes the view', { flying: false }],
    ['another flight starts', { goal: view(-500) }],
  ])('ends when %s', (_, change) => {
    const s = leaves(view(100), false);
    after(s, 60);
    Object.assign(s.cam, change);
    expect(after(s, 1)).toBeNull();
    expect(sweepAt()).toBeNull();
  });
});
