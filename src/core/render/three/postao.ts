// The chain's ambient occlusion (`postpasses.ts`): three's GTAO on the scene's depth at half size, its denoise, and the blend on the picture at
// full size. The sums are three's own, so the picture is; what is left out is work whose answer is known:
// - the denoise reads the depth of a neighbour first. One off the pixel's plane by `depthPhi` or more has a weight of 0: its normal (nine reads of
//   the depth) is not worked out. In a room view that is most neighbours;
// - the occlusion is one number, so its two targets have one channel, not four;
// - the picture is multiplied by the occlusion as it is copied, in one full-screen draw, not in a copy and a blend.
import { NoBlending, RedFormat, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { must } from '../must';
import type * as postpassesTypes from './postpasses';

/** The occlusion's size against the picture's, each axis: a quarter of the pixels. Its radii are in its own texels, so they scale with it. */
export const AO_SCALE = 0.5;
/**
 * The occlusion's blend at full size. The half-size occlusion is read at the four texels round each pixel, each weighed by its bilinear share and
 * by how near its depth is to the pixel's (`tDepth`: the scene's depth, full size), so no occlusion bleeds over an edge. Where no texel's depth
 * is near (a sharp edge), the bilinear share alone keeps the blend whole. `intensity` mixes it toward white, as three's blend does; the picture
 * (`tScene`) times that is the picture drawn. A NaN or Inf sum gives white (no occlusion) for that pixel: one bad value would otherwise blank the
 * frame (seen at 0.75 of the pixels).
 */
const AO_UPSAMPLE = /* glsl */ `
  #include <packing>
  uniform sampler2D tDiffuse;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform vec2 aoSize;
  uniform vec2 cameraNearFar;
  uniform float intensity;
  varying vec2 vUv;
  float viewZ(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).r, cameraNearFar.x, cameraNearFar.y); }
  void main() {
    float z0 = viewZ(vUv);
    vec2 q = vUv * aoSize - 0.5, b = floor(q), f = q - b;
    float sum = 0.0, wsum = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec2 uv = (b + vec2(float(i), float(j)) + 0.5) / aoSize;
      float wb = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y);
      float dz = abs(viewZ(uv) - z0) / max(z0, 1e-3);
      float w = wb * (max(1.0 - dz * 50.0, 0.0) + 1e-3);
      sum += w * texture2D(tDiffuse, uv).r;
      wsum += w;
    }
    float ao = sum / wsum;
    if (isnan(ao) || isinf(ao)) ao = 1.0;
    gl_FragColor = texture2D(tScene, vUv) * vec4(vec3(mix(1.0, ao, intensity)), 1.0);
  }`;

/** The material's shader with `from` in it replaced; a new three with other words in it throws here, at the chain's build. */
function patch(m: threeTypes.ShaderMaterial, from: string, to: string): void {
  if (!m.fragmentShader.includes(from)) {
    throw new Error(`occlusion: three's shader has no ${from}`);
  }
  m.fragmentShader = m.fragmentShader.replace(from, to);
}

const NORMAL_WAS = 'vec3 sampleNormal = getViewNormal(sampleUv);',
  POSITION_WAS = 'vec3 viewPosSample = getViewPosition(sampleUv, sampleDepth);',
  POSITION = `vec3 viewPosSample = getViewPosition(sampleUv, sampleDepth);
    if (abs(dot(viewPos - viewPosSample, viewNormal)) >= depthPhi) return;
    vec3 sampleNormal = getViewNormal(sampleUv);`;

/** three's GTAO pass with the shaders above, and one draw where it had two (the picture's copy, the blend on it). */
class Occluder extends GTAOPass {
  /** The picture the blend reads. */
  private readonly picture: { value: threeTypes.Texture | null } = { value: null };
  private readonly quad = new FullScreenQuad(this.blendMaterial);

  constructor(chain: postpassesTypes.ChainFrame, depth: threeTypes.DepthTexture) {
    const { scene, camera, w, h } = chain;
    super(scene, camera, w, h, { depthTexture: depth }); // no normals given: it works them out from the depth, so it draws no scene
    patch(this.pdMaterial, 'neighborColor = sampleTexel.rgb', 'neighborColor = sampleTexel.rrr');
    patch(this.pdMaterial, 'center = texel.rgb', 'center = texel.rrr');
    patch(this.pdMaterial, 'denoised = texel.rgb', 'denoised = texel.rrr');
    patch(this.pdMaterial, NORMAL_WAS, '');
    patch(this.pdMaterial, POSITION_WAS, POSITION);
    for (const t of [this.gtaoRenderTarget, this.pdRenderTarget]) {
      t.texture.format = RedFormat;
    }
    const blend = this.blendMaterial;
    blend.fragmentShader = AO_UPSAMPLE;
    blend.blending = NoBlending;
    blend.uniforms['tScene'] = this.picture;
    this.output = GTAOPass.OUTPUT.Off; // (three's own passes stop after the denoise)
  }

  override render(...[renderer, to, picture, delta, mask]: Parameters<GTAOPass['render']>): void {
    super.render(renderer, to, picture, delta, mask);
    const blend = this.blendMaterial,
      auto = renderer.autoClear;
    must(blend.uniforms['tDiffuse'], 'the blend reads the occlusion').value = this.pdRenderTarget.texture;
    must(blend.uniforms['intensity'], "the blend's share").value = this.blendIntensity;
    this.picture.value = picture.texture;
    renderer.autoClear = false; // (it covers the target)
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }

  override dispose(): void {
    super.dispose();
    this.quad.dispose();
  }
}

/** The occlusion pass and its blend's uniforms that change: the camera's near and far planes, and the occlusion's size. */
export interface Occlusion {
  ao: GTAOPass;
  nearFar: { value: Vector2 };
  aoSize: { value: Vector2 };
}

/**
 * The ambient occlusion on the scene's `depth`, blended at full size (`AO_UPSAMPLE`). `nearFar` is the blend's uniform for the camera's near
 * and far planes: the camera moves them with the distance.
 */
export function occlusion(chain: postpassesTypes.ChainFrame, depth: threeTypes.DepthTexture): Occlusion {
  const { camera } = chain,
    ao = new Occluder(chain, depth);
  ao.updateGtaoMaterial({ radius: 900, distanceExponent: 1.4, thickness: 600, scale: 1.2 });
  ao.updatePdMaterial({ radius: 4 * AO_SCALE });
  ao.blendIntensity = 0.85;
  const blend = ao.blendMaterial,
    nearFar = { value: new Vector2(camera.near, camera.far) },
    aoSize = { value: new Vector2(1, 1) };
  blend.uniforms['tDepth'] = { value: depth };
  blend.uniforms['aoSize'] = aoSize;
  blend.uniforms['cameraNearFar'] = nearFar;
  return { ao, nearFar, aoSize };
}
