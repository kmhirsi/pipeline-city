// A rear slot's cover slides onto its opening once the card is out, and off it before a card goes in (`covers.ts`).
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { coversSlide, slideCover, stepCovers } from './covers';

/** A machine as the covers read it: only who it is. */
const machine = (): object => ({});

function cover() {
  const root = new Group(),
    mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial()),
    o = new Group().add(mesh);
  o.position.z = 10;
  root.add(o);
  return { root, o, mesh };
}

describe("a rear slot's cover", () => {
  it('comes from the glass side, see-through, and ends on its opening, solid', () => {
    const m = machine(),
      { o, mesh } = cover(),
      own = mesh.material;
    expect(coversSlide(m)).toBe(false);
    slideCover(m, o, true);
    expect(o.position.z).toBeGreaterThan(500);
    stepCovers(m, 0.01);
    expect(mesh.material.opacity).toBeLessThan(0.1);
    expect(coversSlide(m)).toBe(true);
    stepCovers(m, 1);
    expect(o.position.z).toBe(10);
    expect(mesh.material).toBe(own);
    expect(coversSlide(m)).toBe(false);
  });

  it('slides off and is gone; one that turns back on its way goes on from there', () => {
    const m = machine(),
      { root, o } = cover();
    slideCover(m, o, false);
    stepCovers(m, 0.1);
    const { z } = o.position;
    expect(z).toBeGreaterThan(10);
    slideCover(m, o, true);
    stepCovers(m, 0);
    expect(o.position.z).toBeCloseTo(z, 6);
    slideCover(m, o, false);
    stepCovers(m, 1);
    expect(o.parent).toBeNull();
    expect(root.children).toHaveLength(0);
  });
});
