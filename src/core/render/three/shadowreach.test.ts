// The lights the shadow cache asks for a new map (`shadowreach.ts`).
import { describe, expect, it } from 'vitest';
import { DirectionalLight, WebGLRenderTarget } from 'three';
import { LightReach, drawsOwnMap } from './shadowreach';

const sunOf = (reach: LightReach): DirectionalLight => {
  const l = new DirectionalLight();
  l.shadow.autoUpdate = false;
  l.shadow.map = new WebGLRenderTarget(4, 4);
  reach.of(l);
  return l;
};

describe('LightReach.askAll', () => {
  it('asks each light for a map, but not the one whose owner says when it is drawn', () => {
    const reach = new LightReach(),
      lamp = sunOf(reach),
      city = sunOf(reach);
    drawsOwnMap(city);
    reach.askAll();
    expect(lamp.shadow.needsUpdate).toBe(true);
    expect(city.shadow.needsUpdate).toBe(false);
  });
});
