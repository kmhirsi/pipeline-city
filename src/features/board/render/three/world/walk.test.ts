// The walk's keys and pace, and the height a view shows at the machine.
import { describe, expect, it, test } from 'vitest';
import { heightAt } from '@/core/render/three/camera';
import { lookBy } from '@/core/render/three/freelook';
import { CASE } from '../../layout/layout';
import { LOOK_Z } from './consts';
import { machineHeight } from './machineview';
import type { OrbitView } from './types';
import { paceOf, wayOf } from './walk';

/** A view head on at the middle of the case. */
const FRONT: OrbitView = {
  x: CASE.x + CASE.w / 2,
  y: -(CASE.y + CASE.h / 2),
  z: LOOK_Z,
  yaw: 0,
  pitch: 0,
  height: 20_000,
  fov: 29,
};

/** The height at the machine once the eye has turned so far away from it. */
const at = (yaw: number): number => machineHeight(lookBy(FRONT, { yaw, pitch: 0 }), CASE);

describe('the keys that are down', () => {
  it('ask for a way together, and two that oppose each other for none', () => {
    expect(wayOf(new Set(['ArrowUp', 'ArrowRight']), false)).toStrictEqual({ ahead: 1, side: 1, up: 0, run: false });
    expect(wayOf(new Set(['KeyA', 'KeyD', 'KeyE']), true)).toStrictEqual({ ahead: 0, side: 0, up: 1, run: true });
  });

  it('that are the same way twice are no faster', () => {
    expect(wayOf(new Set(['KeyW', 'ArrowUp']), false).ahead).toBe(1);
  });
});

test('the walk is slower by the machine', () => {
  const far = paceOf({ ...FRONT, height: 60_000 }, CASE),
    near = paceOf({ ...FRONT, height: 6000 }, CASE);
  expect(near).toBeLessThan(far / 2);
  expect(near).toBeGreaterThan(0);
});

describe('the height at the machine', () => {
  it('is the picture’s own in front of the case', () => {
    expect(machineHeight(FRONT, CASE)).toBeCloseTo(heightAt(FRONT, LOOK_Z), 0);
  });

  it('grows as the eye turns away from the case, where it stands', () => {
    expect(at(0.8)).toBeGreaterThan(at(0) * 1.5);
    expect(at(1.6)).toBeGreaterThan(at(0.8) * 1.5);
    expect(at(3.1)).toBeGreaterThan(at(0));
  });
});
