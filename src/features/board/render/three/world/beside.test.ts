// What a frame gives the PC beside the one in focus, and the pointer over it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { machinesView, NO_MACHINES } from '@/app/machinesView';
import { setLayoutTier } from '../../layout/layout';
import { besideFrame, besideHit, nearest } from './beside';
import { twoPcs } from './pcs.testkit';
import { pcId, pcOf } from './pointer';

beforeEach(() => {
  setLayoutTier(2, 2);
});
afterEach(() => {
  setLayoutTier(0, 0);
  machinesView.value = NO_MACHINES;
});

/** A camera straight in front of PC 2's case. */
function before(at: Vector3): PerspectiveCamera {
  const camera = new PerspectiveCamera(30, 1, 1, 100_000);
  camera.position.set(at.x + 500, at.y + 500, at.z + 10_000);
  camera.updateMatrixWorld();
  return camera;
}

describe('the pointer over the PC beside', () => {
  it('meets its case where it stands, unless something nearer hides it', () => {
    const { c, two } = twoPcs(),
      at = two.root.position,
      camera = before(at),
      mid = { nx: 0, ny: 0, before: null };
    expect(besideHit(c.held, camera, mid)?.z).toBeCloseTo(at.z + 500);
    expect(besideHit(c.held, camera, { ...mid, nx: 0.9 })).toBeNull();
    expect(besideHit(c.held, camera, { ...mid, before: new Vector3(at.x + 500, at.y + 500, at.z + 2000) })).toBeNull();
  });

  it('is named by its number', () => {
    expect([pcOf(pcId(2)), pcOf('cpu'), pcOf(null)]).toStrictEqual([2, null, null]);
  });
});

describe('a frame of the PC beside', () => {
  it('shows it as the sim’s short account says: on or off', () => {
    const { c, calls } = twoPcs();
    machinesView.value = {
      inView: 1,
      machines: [
        {
          id: 2,
          kind: 'pc',
          name: 'PC 2',
          powered: true,
          phase: 'running',
          programsPerMinute: 0,
          incomePerMinute: 0,
          load: 0,
          wallW: 0,
          clients: [],
          warnings: [],
        },
      ],
    };
    besideFrame(c.held, 0.1);
    expect(calls.two.frame).toHaveBeenCalledWith(expect.objectContaining({ powered: true, phase: 'running' }), {
      dt: 0.1,
    });
  });

  it('reads the nearest PC, each at its place', () => {
    const { c, two } = twoPcs(),
      far = (x: number) => nearest(c.held, (spot) => Math.abs(spot.x - x));
    expect([far(10), far(two.root.position.x - 20)]).toStrictEqual([10, 20]);
  });
});
