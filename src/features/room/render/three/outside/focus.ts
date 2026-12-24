// The city out of focus (`view.ts`). The room's camera looks at a thing in the room, and a lens that is sharp there draws the city, far
// behind it, soft: each point of it a small disc, each lamp at night a round of light. So the picture has a depth that a sharp backdrop does
// not have, and the eye goes to the desk. The disc grows as the eye comes near its subject (`softness`), and it is gone when the eye looks
// out of the window. The picture goes to half its size, a disc of taps spreads it, a ring of taps closes the gaps between them.
import { HalfFloatType, NoBlending, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { M } from './planview';

/**
 * The lens's opening (m). The disc of a far point, as a share of the frame's height, is this over the height the eye shows at its subject:
 * the whole room in the frame leaves the city nearly sharp, a part of the machine in the frame makes rounds of its lamps.
 */
const APERTURE = 0.0065;
/** The widest disc (its radius, a share of the frame's height): a wider one hides the city, and costs taps. */
const WIDEST = 0.014;
/**
 * The eye's subject stands this far in front of the glass (m): at `AT_GLASS` or nearer the eye looks out, and the city is sharp; from
 * `IN_ROOM` on it looks at a thing in the room, and the disc is whole.
 */
const AT_GLASS = 0.13,
  IN_ROOM = 0.3;
/** Under this radius (screen pixels) the picture stays as it is drawn: the pass does not run. */
const SHARP_PX = 0.35;
/** The quad shows the soft picture alone from this radius (screen pixels); under it, a mix with the sharp one. */
const SOFT_PX = 1.5;
/** The taps of the disc. */
const TAPS = 40;

/** What the room's eye looks at: its distance (room units) and the height it shows there (room units). */
export interface Focus {
  at: number;
  shows: number;
}

/** The lens of a draw: the disc's radius (the picture's pixels) and the soft picture's share in the quad. */
export interface Lens {
  disc: number;
  soft: number;
}

/**
 * The radius of a far point's disc (a share of the frame's height) for an eye that looks at `focus`, which stands `gap` room units in
 * front of the glass along its line of sight. `m`: room units a metre. No focus: a sharp picture.
 */
export function softness(focus: Focus | undefined, gap: number, m: number): number {
  if (!focus || focus.shows <= 0) {
    return 0;
  }
  const k = Math.min(1, Math.max(0, (gap / m - AT_GLASS) / (IN_ROOM - AT_GLASS)));
  return Math.min(WIDEST, (APERTURE * m) / focus.shows / 2) * k * k * (3 - 2 * k);
}

/** A look at the window: the room's camera, what it looks at, and the frame's height (pixels). */
interface Sight {
  camera: threeTypes.PerspectiveCamera;
  focus?: Focus | undefined;
  fh: number;
}

/**
 * The lens for a look through the glass (`glass`: the window's quad): the disc's radius in the picture's pixels (`ss` of them a screen
 * pixel), and how much of the soft picture the quad shows (0: the pass does not run).
 */
export function lensOf({ camera, focus, fh }: Sight, glass: threeTypes.Object3D, ss: number): Lens {
  if (!focus) {
    return { disc: 0, soft: 0 };
  }
  const eye = camera.getWorldPosition(new Vector3()),
    ahead = camera.getWorldDirection(new Vector3()),
    reach = ahead.z < -1e-3 ? (glass.getWorldPosition(new Vector3()).z - eye.z) / ahead.z : focus.at,
    px = softness(focus, reach - focus.at, M) * fh;
  return { disc: px * ss, soft: px < SHARP_PX ? 0 : Math.min(1, px / SOFT_PX) };
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// `fr`: the share of the source its picture fills (the targets only grow); `px`: the source's texel. A tap stays in the picture
const TAP = /* glsl */ `
uniform sampler2D src;
uniform vec2 fr, px;
uniform float radius;
varying vec2 vUv;
vec3 tap(vec2 d) { return texture2D(src, clamp(vUv * fr + d * px, 0.5 * px, fr - 0.5 * px)).rgb; }`;

/** The picture at half its size. A bad pixel is held down, so a disc of it does not spread. */
const DOWN = /* glsl */ `${TAP}
vec3 safe(vec3 c) { return min(max(c, vec3(0.0)), vec3(1e3)); }
void main() {
  gl_FragColor = vec4((safe(tap(vec2(-1.0, -1.0))) + safe(tap(vec2(1.0, -1.0))) + safe(tap(vec2(-1.0, 1.0))) + safe(tap(vec2(1.0, 1.0)))) * 0.25, 1.0);
}`;

/** The lens's disc: taps on a spiral that fills it evenly (the golden angle), each the same weight, so a lamp is a flat round of light. */
const DISC = /* glsl */ `${TAP}
void main() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${TAPS}; i++) {
    float f = float(i), r = sqrt((f + 0.5) / ${TAPS}.0) * radius, a = f * 2.39996323;
    sum += tap(vec2(cos(a), sin(a)) * r);
  }
  gl_FragColor = vec4(sum / ${TAPS}.0, 1.0);
}`;

/** The gaps between the disc's taps closed: a small ring of taps, as wide as the taps stand apart. */
const FILL = /* glsl */ `${TAP}
void main() {
  float r = radius * ${(1.6 / Math.sqrt(TAPS)).toFixed(4)};
  vec3 sum = tap(vec2(0.0)) * 2.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.78539816 + 0.39;
    sum += tap(vec2(cos(a), sin(a)) * r);
  }
  gl_FragColor = vec4(sum / 10.0, 1.0);
}`;

/** A step of the pass: its material and the uniforms it reads (see `TAP`). */
interface Step {
  mat: ShaderMaterial;
  u: {
    src: threeTypes.IUniform<threeTypes.Texture | null>;
    fr: threeTypes.IUniform<Vector2>;
    px: threeTypes.IUniform<Vector2>;
    radius: threeTypes.IUniform<number>;
  };
}

const step = (fragmentShader: string): Step => {
  const u: Step['u'] = {
    src: { value: null },
    fr: { value: new Vector2(1, 1) },
    px: { value: new Vector2(1, 1) },
    radius: { value: 0 },
  };
  const mat = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { ...u },
  });
  return { mat, u };
};

/** A target and the size of the picture in it. */
export interface Picture {
  target: WebGLRenderTarget;
  w: number;
  h: number;
}

export class CityFocus {
  private a: WebGLRenderTarget | null = null;
  private b: WebGLRenderTarget | null = null;
  private readonly down = step(DOWN);
  private readonly disc = step(DISC);
  private readonly fill = step(FILL);
  private readonly quad = new FullScreenQuad(this.down.mat);

  /**
   * The soft picture of `source` (its target's first `w` by `h` pixels), at half its size: a disc of `radius` of the source's pixels round
   * each point.
   */
  run(renderer: threeTypes.WebGLRenderer, source: Picture, radius: number): Picture {
    const [a, b] = this.fit(source.target.width, source.target.height);
    const half = { w: Math.max(1, Math.ceil(source.w / 2)), h: Math.max(1, Math.ceil(source.h / 2)) };
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    this.pass(renderer, this.down, { from: source, to: { target: a, ...half }, radius: 0 });
    this.pass(renderer, this.disc, { from: { target: a, ...half }, to: { target: b, ...half }, radius: radius / 2 });
    this.pass(renderer, this.fill, { from: { target: b, ...half }, to: { target: a, ...half }, radius: radius / 2 });
    renderer.autoClear = auto;
    return { target: a, ...half };
  }

  private pass(
    renderer: threeTypes.WebGLRenderer,
    { mat, u }: Step,
    { from, to, radius }: { from: Picture; to: Picture; radius: number },
  ): void {
    const { width, height, texture } = from.target;
    u.src.value = texture;
    u.fr.value.set(from.w / width, from.h / height);
    u.px.value.set(1 / width, 1 / height);
    u.radius.value = radius;
    to.target.viewport.set(0, 0, to.w, to.h);
    to.target.scissor.set(0, 0, to.w, to.h);
    to.target.scissorTest = true;
    renderer.setRenderTarget(to.target);
    this.quad.material = mat;
    this.quad.render(renderer);
  }

  /** The two targets for a picture of this size: they only change with the picture's target. */
  private fit(w: number, h: number): [WebGLRenderTarget, WebGLRenderTarget] {
    const tw = Math.ceil(w / 2),
      th = Math.ceil(h / 2);
    if (!this.a || !this.b || this.a.width !== tw || this.a.height !== th) {
      this.a?.dispose();
      this.b?.dispose();
      this.a = new WebGLRenderTarget(tw, th, { type: HalfFloatType, depthBuffer: false });
      this.b = new WebGLRenderTarget(tw, th, { type: HalfFloatType, depthBuffer: false });
    }
    return [this.a, this.b];
  }

  dispose(): void {
    this.a?.dispose();
    this.b?.dispose();
    this.down.mat.dispose();
    this.disc.mat.dispose();
    this.fill.mat.dispose();
    this.quad.dispose();
  }
}
