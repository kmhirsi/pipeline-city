// The gear of the racks (docs/render/rack.md "The gear"): its cost from afar, what a pose moves, what the battery supply's overlay says. No WebGL.
import { afterAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import type * as three from 'three';
import { isMesh } from '@/core/render/three/nodes';
import { quietCanvas } from '../../testutil';
import { mm } from '../plan';
import { RackGear } from './gear';
import { FULL_PLAN, HALF_PLAN } from './layout';
import { AT_WORK, PLAYS } from './plays';
import type * as playTypes from './plays';

quietCanvas();

const half = new RackGear(HALF_PLAN),
  racks = [half, new RackGear(FULL_PLAN)];
afterAll(() => {
  for (const g of racks) {
    g.dispose();
  }
});

const camAt = (z: number): PerspectiveCamera => {
  const cam = new PerspectiveCamera(40, 16 / 9, 10, 1e6);
  cam.position.set(0, mm(240), z);
  return cam;
};
const vertices = (m: three.Mesh): number =>
  (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) *
  ('count' in m && typeof m.count === 'number' ? m.count : 1);
/** Sets the gear at the share `u` of a play. */
function play(g: RackGear, { pose, state, overlay }: playTypes.GearPlay, u: number): void {
  g.show({ ...AT_WORK, ...state?.(u) });
  g.pose(pose?.(u) ?? {}, 0.1);
  g.overlay(overlay ?? null);
  g.run(u);
}
/** What a rack's gear draws: how many meshes, and their vertices. */
function drawn(g: RackGear): { draws: number; vertices: number } {
  const all: three.Mesh[] = [];
  g.root.traverseVisible((o) => {
    if (isMesh(o)) {
      all.push(o);
    }
  });
  return { draws: all.length, vertices: all.reduce((n, m) => n + vertices(m), 0) };
}

describe('the gear from afar', () => {
  it('is at most 12 draws and 25,000 vertices for the two racks together', () => {
    const cost = racks.map((g) => {
      g.show(AT_WORK);
      g.see(camAt(mm(3000)), 1080);
      g.run(1);
      return drawn(g);
    });
    expect(cost.reduce((n, c) => n + c.draws, 0)).toBeLessThanOrEqual(12);
    expect(cost.reduce((n, c) => n + c.vertices, 0)).toBeLessThanOrEqual(25_000);
  });

  it('keeps the real model of a device that is out, and is whole again near', () => {
    for (const g of racks) {
      const { draws: far } = drawn(g);
      g.pose({ switch: { out: 1 } });
      expect(drawn(g).draws).toBeGreaterThan(far);
      g.pose({});
      expect(drawn(g).draws).toBe(far);
      g.see(camAt(mm(900)), 1080);
      expect(drawn(g).draws).toBeGreaterThan(far * 3);
    }
  });
});

describe('the plays', () => {
  it.each(Object.entries(PLAYS))('plays %s without an error', (_, p) => {
    for (const u of [0, 0.5, 1]) {
      play(half, p, u);
    }
    half.overlay(null);
    half.pose({});
    expect(half.root.children.length).toBeGreaterThan(0);
  });
});
