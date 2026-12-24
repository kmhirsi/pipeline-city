import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { lensOf, softness } from './focus';
import { M } from './planview';

describe("the city out of the lens's focus", () => {
  it('is sharp when the eye has no subject', () => {
    expect(softness(undefined, 5 * M, M)).toBe(0);
    expect(softness({ at: 10_000, shows: 0 }, 5 * M, M)).toBe(0);
  });

  it('is sharp when the subject stands at the glass, soft when it stands in the room', () => {
    const focus = { at: 20_000, shows: 0.6 * M };
    expect(softness(focus, 0.1 * M, M)).toBe(0);
    expect(softness(focus, 0.2 * M, M)).toBeGreaterThan(0);
    expect(softness(focus, 0.2 * M, M)).toBeLessThan(softness(focus, 1.5 * M, M));
    expect(softness(focus, 1.5 * M, M)).toBe(softness(focus, 4 * M, M));
  });

  it('grows as the eye comes near its subject, up to a widest disc', () => {
    const gap = 2 * M,
      room = softness({ at: 60_000, shows: 3 * M }, gap, M),
      desk = softness({ at: 20_000, shows: 0.8 * M }, gap, M),
      part = softness({ at: 4000, shows: 0.05 * M }, gap, M),
      nearer = softness({ at: 2000, shows: 0.02 * M }, gap, M);
    expect(room).toBeGreaterThan(0);
    expect(desk).toBeGreaterThan(room);
    expect(part).toBeGreaterThan(desk);
    expect(nearer).toBe(part);
    expect(part).toBeLessThan(0.02);
  });

  it('gives the lens of a look: no pass without a subject, a disc in picture pixels with one', () => {
    const camera = new PerspectiveCamera(26, 16 / 9, 100, 1e6),
      glass = new Object3D();
    camera.position.set(0, 0, 5 * M);
    glass.position.set(0, 0, 0);
    camera.updateMatrixWorld();
    glass.updateMatrixWorld();
    expect(lensOf({ camera, fh: 1080 }, glass, 2)).toStrictEqual({ disc: 0, soft: 0 });
    const one = lensOf({ camera, focus: { at: 2 * M, shows: 0.3 * M }, fh: 1080 }, glass, 1),
      two = lensOf({ camera, focus: { at: 2 * M, shows: 0.3 * M }, fh: 1080 }, glass, 2);
    expect(one.disc).toBeGreaterThan(1);
    expect(two.disc).toBeCloseTo(one.disc * 2, 6);
    expect(one.soft).toBe(1);
    // (the eye looks at the glass itself: a sharp city)
    expect(lensOf({ camera, focus: { at: 5 * M, shows: 2 * M }, fh: 1080 }, glass, 2).soft).toBe(0);
  });
});
