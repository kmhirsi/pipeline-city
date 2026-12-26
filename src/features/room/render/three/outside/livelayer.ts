// What moves in the city, over a picture of what stands still (`citystill.ts`): each frame the still picture is copied into a target of its
// own, with the depth its alpha holds (`away.ts`), and the moving things are drawn into that: they go behind the towers as in a single draw.
import { AlwaysDepth, HalfFloatType, NoBlending, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** The camera's layer of the things that move. The still picture is drawn without it. */
export const LIVE = 1;

/** The still things stand this much further off (a share) than the picture's alpha says: it is in half floats, and a wheel stands on the road. */
const BEHIND = 0.997;

const VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// `depthOf`: a depth of the camera's from one over the distance (its projection's last two terms)
const FRAG = /* glsl */ `
uniform sampler2D still;
uniform vec2 depthOf;
void main() {
  vec4 c = texelFetch(still, ivec2(gl_FragCoord.xy), 0);
  gl_FragColor = c;
  gl_FragDepth = c.a > 0.0 ? clamp(0.5 + 0.5 * (depthOf.y * c.a * ${BEHIND} - depthOf.x), 0.0, 1.0) : 1.0;
}`;

/** The still picture: its target, and the camera and the size (pixels) it was drawn with. */
interface StillPicture {
  still: WebGLRenderTarget;
  cam: threeTypes.PerspectiveCamera;
  w: number;
  h: number;
}

export class LiveLayer {
  private target: WebGLRenderTarget | null = null;
  private readonly u = { still: { value: null as threeTypes.Texture | null }, depthOf: { value: new Vector2() } };
  private readonly quad = new FullScreenQuad(
    new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.u,
      blending: NoBlending,
      depthFunc: AlwaysDepth,
    }),
  );

  /** The target for a still picture held in one of `w` by `h` pixels. */
  private fit(w: number, h: number): WebGLRenderTarget {
    if (this.target?.width !== w || this.target.height !== h) {
      this.target?.dispose();
      this.target = new WebGLRenderTarget(w, h, { type: HalfFloatType });
    }
    return this.target;
  }

  /** The still picture with what moves in `scene` drawn over it. */
  draw(
    renderer: threeTypes.WebGLRenderer,
    scene: threeTypes.Scene,
    { still, cam, w, h }: StillPicture,
  ): WebGLRenderTarget {
    const target = this.fit(still.width, still.height),
      p = cam.projectionMatrix.elements,
      auto = renderer.autoClear,
      { mask } = cam.layers;
    target.viewport.set(0, 0, w, h);
    target.scissor.set(0, 0, w, h);
    target.scissorTest = true;
    this.u.still.value = still.texture;
    this.u.depthOf.value.set(p[10], p[14]);
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
    cam.layers.set(LIVE);
    renderer.render(scene, cam);
    cam.layers.mask = mask;
    renderer.autoClear = auto;
    return target;
  }

  dispose(): void {
    this.target?.dispose();
    this.quad.material.dispose();
    this.quad.dispose();
  }
}
