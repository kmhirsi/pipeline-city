import { CubeTexture } from 'three';
import { describe, expect, it } from 'vitest';
import { SUPER, heldTint, superFor, windowQuad } from './quad';

describe("the window's quad", () => {
  it("shows the glass's share of the light to an eye at the room's set level", () => {
    expect(heldTint(0.47)).toBe(0.47);
    expect(heldTint(0.47, 1)).toBeCloseTo(0.47, 9);
  });

  it('takes back most of an opened eye: the day outside does not burn to white behind a part', () => {
    const open = heldTint(0.47, 4);
    // (the eye lets 4 times the light in; the window is then under twice its own level, not at 4 times)
    expect(open * 4).toBeLessThan(0.47 * 2);
    expect(open * 4).toBeGreaterThan(0.47);
    expect(heldTint(0.47, 8)).toBeLessThan(open);
  });

  it('stands in the opening, casts no shadow, and starts with no grade and no glow', () => {
    const { quad, mesh } = windowQuad([100, 200, 4000, 3000, -1500], new CubeTexture(), 0.47);
    expect(mesh.position.toArray()).toStrictEqual([100, 200, -1500]);
    expect(mesh.geometry.parameters.width).toBe(4000);
    expect(mesh.geometry.parameters.height).toBe(3000);
    expect(mesh.castShadow).toBe(false);
    expect(quad.uniforms.toe.value.y).toBe(0);
    expect(quad.uniforms.glowK.value).toBe(0);
    expect(quad.uniforms.tint.value.r).toBeCloseTo(0.47, 6);
    expect(SUPER).toBeGreaterThanOrEqual(1);
    // (the grade works on the live picture only: another camera sees the sky's cube as it is)
    expect(quad.fragmentShader).toContain('live > 0.5 && toe.y > 0.0');
    mesh.geometry.dispose();
    quad.dispose();
  });

  it('draws the picture at SUPER up to a 1080p frame, and at less on a larger one, never under 1', () => {
    expect(superFor(400, 300)).toBe(SUPER);
    expect(superFor(1920, 1080)).toBe(SUPER);
    expect(superFor(2560, 1440)).toBe(1.75);
    expect(superFor(3840, 2032)).toBe(1.25);
    expect(superFor(3840, 2160)).toBe(1.25);
    expect(superFor(7680, 4320)).toBe(1);
    expect(superFor(0, 0)).toBe(SUPER);
    // (the picture of a larger frame never has fewer pixels than a 1080p frame's)
    for (const [w, h] of [
      [2560, 1440],
      [3440, 1440],
      [3840, 2160],
    ] as const) {
      expect(w * h * superFor(w, h) ** 2).toBeGreaterThanOrEqual(1920 * 1080 * SUPER ** 2);
    }
  });
});
