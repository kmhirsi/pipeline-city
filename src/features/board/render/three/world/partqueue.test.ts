// When the steps of a phase start (`partplay.ts`, `begin`): in turn, beside the one before, or a moment after it, and never while the side panel is in the way.
import { describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { startMotion } from '../partmotion';
import { begin, moving, newMoves, stepMoves } from './partplay';
import type * as partstepsTypes from './partsteps';

type Step = partstepsTypes.Step;

const root = new Group();

/** A step with no object that notes its start. */
const noted = (starts: string[], name: string, how: Pick<Step, 'after' | 'beside'> = {}): Step => {
  const play = () => {
    starts.push(name);
    return startMotion(root, [], { kind: 'ram', dir: 'out' });
  };
  return Object.assign(play, how);
};

const machine = () => ({ root, holdDetail: vi.fn<() => void>(), doorClear: true });

describe('the steps of a phase', () => {
  it('start in turn, or a moment after the one before while that one still plays', () => {
    const mv = newMoves(),
      starts: string[] = [],
      soon = { after: 0.2 },
      steps = [noted(starts, 'a'), noted(starts, 'b', soon), noted(starts, 'c', soon), noted(starts, 'd')];
    begin(mv, machine(), { steps, objs: [] });
    expect(starts).toStrictEqual(['a']);
    stepMoves(mv, 0.1);
    expect(starts).toStrictEqual(['a']);
    stepMoves(mv, 0.11);
    expect(starts).toStrictEqual(['a', 'b']);
    stepMoves(mv, 0.2);
    expect(starts).toStrictEqual(['a', 'b', 'c']);
    // (the last one waits until all of them are over)
    stepMoves(mv, 0.6);
    expect(starts).toHaveLength(3);
    stepMoves(mv, 60);
    expect(starts).toStrictEqual(['a', 'b', 'c', 'd']);
    stepMoves(mv, 60);
    expect(moving(mv)).toBe(false);
  });

  it('wait, the first one too, until the side panel is out of the way', () => {
    const mv = newMoves(),
      starts: string[] = [],
      m = machine();
    m.doorClear = false;
    begin(mv, m, { steps: [noted(starts, 'radiator')], objs: [] });
    stepMoves(mv, 1);
    expect(starts).toStrictEqual([]);
    m.doorClear = true;
    stepMoves(mv, 0.01);
    expect(starts).toStrictEqual(['radiator']);
  });
});
