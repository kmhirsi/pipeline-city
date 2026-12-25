import { PointLight, ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { elbow } from './elbowlight';

describe('the elbow light', () => {
  it('is a point light with a mark the shader reads, and its two lengths', () => {
    const l = new PointLight();
    elbow(l, 3000, 2000);
    expect([l.decay, l.distance]).toStrictEqual([-3000, 2000]);
    expect(l.castShadow).toBe(false);
  });
  it('leaves an ordinary point light as three has it', () => {
    const f = ShaderChunk.lights_pars_begin;
    expect(f.split('pointLight.decay < 0.0')).toHaveLength(2);
    expect(f).toContain('getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay )');
  });
});
