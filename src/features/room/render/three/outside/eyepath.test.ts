import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { EyePath } from './eyepath';

/** The eye at frame `i` of an even move: a step along x and a turn a frame. */
function eye(i: number): PerspectiveCamera {
  const c = new PerspectiveCamera(40, 1, 1, 100);
  c.position.set(10 * i, 5, 0);
  c.rotation.y = 0.01 * i;
  c.updateMatrixWorld(true);
  return c;
}

describe('EyePath', () => {
  it('sees an even move some frames ahead', () => {
    const p = new EyePath();
    for (let i = 0; i <= 40; i++) {
      p.note(eye(i), true);
    }
    const c = p.ahead(eye(40), 3);
    expect(c.position.x).toBeCloseTo(430, 3);
    expect(c.rotation.y).toBeCloseTo(0.43, 5);
    // the camera it was given is not moved
    expect(eye(40).position.x).toBe(400);
  });

  it('stays where the eye is after a jump, or a frame that was not noted', () => {
    const p = new EyePath();
    for (let i = 0; i <= 10; i++) {
      p.note(eye(i), true);
    }
    p.note(eye(30), false);
    expect(p.ahead(eye(30), 3).position.x).toBeCloseTo(300, 6);
  });
});
