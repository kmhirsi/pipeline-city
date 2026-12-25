import {
  DepthTexture,
  HalfFloatType,
  Mesh,
  PerspectiveCamera,
  RedFormat,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three';
import type * as threeTypes from 'three';
import { assert, describe, expect, it } from 'vitest';
import { occlusion } from './postao';

/** What a pass draws with and what it draws on, as the occlusion gives them to the renderer. */
interface Draw {
  material: ShaderMaterial;
  to: threeTypes.WebGLRenderTarget | null;
}

const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer => typeof x === 'object' && x !== null && 'render' in x;

/** A renderer that notes each draw. */
function noting(): { renderer: threeTypes.WebGLRenderer; draws: Draw[]; clears: () => boolean } {
  const draws: Draw[] = [];
  let to: threeTypes.WebGLRenderTarget | null = null;
  const renderer = {
    autoClear: true,
    getClearColor: () => null,
    getClearAlpha: () => 1,
    setClearColor: () => null,
    setClearAlpha: () => null,
    clear: () => null,
    setRenderTarget: (t: threeTypes.WebGLRenderTarget | null) => {
      to = t;
    },
    render: (o: unknown) => {
      assert(o instanceof Mesh);
      const m: unknown = o.material;
      assert(m instanceof ShaderMaterial);
      draws.push({ material: m, to });
    },
  };
  assert(isRenderer(renderer));
  return { renderer, draws, clears: () => renderer.autoClear };
}

const made = () => {
  const chain = { scene: new Scene(), camera: new PerspectiveCamera(), w: 64, h: 32 };
  return occlusion(chain, new DepthTexture(64, 32));
};

describe('the ambient occlusion pass', () => {
  it('draws the occlusion, its denoise, and the picture times it in one draw', () => {
    const { ao } = made(),
      { renderer, draws, clears } = noting(),
      picture = new WebGLRenderTarget(64, 32),
      to = new WebGLRenderTarget(64, 32);
    ao.render(renderer, to, picture, 0, false);
    expect(draws.map((d) => d.material)).toStrictEqual([ao.gtaoMaterial, ao.pdMaterial, ao.blendMaterial]);
    expect(draws.map((d) => d.to)).toStrictEqual([ao.gtaoRenderTarget, ao.pdRenderTarget, to]);
    expect(ao.blendMaterial.uniforms['tScene']?.value).toBe(picture.texture);
    expect(ao.blendMaterial.uniforms['tDiffuse']?.value).toBe(ao.pdRenderTarget.texture);
    expect(clears()).toBe(true); // (put back as it was)
  });

  it('keeps the occlusion in one channel, and reads that one', () => {
    const { ao } = made();
    for (const t of [ao.gtaoRenderTarget, ao.pdRenderTarget]) {
      expect([t.texture.format, t.texture.type]).toStrictEqual([RedFormat, HalfFloatType]);
    }
    expect(ao.pdMaterial.fragmentShader).not.toMatch(/texel\.rgb\b/iu);
  });

  it("works out a neighbour's normal only once its depth says it counts", () => {
    const { ao } = made(),
      f = ao.pdMaterial.fragmentShader;
    expect(f.split('getViewNormal(sampleUv)')).toHaveLength(2);
    expect(f.indexOf('>= depthPhi) return;')).toBeLessThan(f.indexOf('getViewNormal(sampleUv)'));
  });
});
