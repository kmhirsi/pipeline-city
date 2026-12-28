// The clouds' map (`skyclouds.ts` reads it for the sky): the heaps marched through their volume, a real layer of cumulus over the land from
// `BASE` to `TOP` metres. Each texel is a direction (`CLOUD_LAYOUT`); the march along it adds up how much cloud the eye meets, how much of the
// sun reaches each part through the cloud toward it (so a heap has a lit side, a dark side and a grey base), how much sky it sees, and how
// much air lies in front. The sky's shader gives those the hour's colours. The march is dear, so the map is drawn in strips, one a draw of
// the city's picture, into a second map that takes the first one's place when it is full. The wind turns the whole field round the window:
// between two maps the reader turns the finished one by the same angle, so the heaps drift without a step.
import { HalfFloatType, LinearFilter, NoBlending, ShaderMaterial, Vector3, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { cloudNoise, noiseMaterial } from './cloudnoise';
import { CLOUD_LAYOUT } from './skyclouds';

/** The map's size and the march's steps, at High and at Low; the noise's size. */
const SIZES = { high: { w: 2048, h: 512, steps: 64, noise: 128 }, low: { w: 1024, h: 256, steps: 40, noise: 64 } };
/** The strips a map is drawn in (Medium: more, `MEDIUM_CLOUD_STRIPS` in `detail.ts`). */
const STRIPS = 32;
/** The wind: how fast it turns the field round the window (rad/s), and how fast the billows change (noise periods a second). */
const WIND = 0.0022,
  CHURN = 0.0005;
/** The light on the heaps at night (the moon's, high and from one side), and how far under the horizon the sun is when it is all theirs. */
const NIGHT_LIGHT = [0.42, 0.84, -0.34] as const,
  NIGHT_UNDER = 0.14;
/** A map of more strips than `STRIPS` is drawn whole when the look jumps past this (a set hour): the sun's turn (its cosine), the cover. */
const JUMP = { cos: 0.87, cover: 0.25 };

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** The cloud's density at a point, and its depth toward the sun. */
const FRAG_CLOUD = /* glsl */ `
precision highp sampler3D;
${CLOUD_LAYOUT}
uniform sampler3D tNoise;
uniform vec3 sun;
uniform float turn, churn, cover;
varying vec2 vUv;
// the layer (m), how far the march goes, the cloud's density (per m at its fullest), the air's reach (m)
const float BASE = 1250.0, TOP = 2900.0, FAR = 52000.0, THICK = 0.024, AIR = 15000.0;

// (the map's red, which keeps to the middle of its range, spread over 0 to 1)
float body(vec3 q) { return smoothstep(0.5, 0.86, textureLod(tNoise, q, 0.0).r); }
// how full the air is at p before its billows (0 to 1): a heap's plan, and its height by how deep in the plan p is (a flat base, a round top)
float shape(vec3 p) {
  float h = (p.y - BASE) / (TOP - BASE);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  // (wide cells pull the plan about and its two parts are turned, so the noise's lattice does not show as square heaps)
  vec3 pull = textureLod(tNoise, vec3(p.xz / 30000.0, 0.13), 0.0).rgb;
  vec2 q = p.xz + vec2(2800.0 * (pull.g - 0.5), 1400.0 * (pull.b - 0.5));
  float c = 0.6 * body(vec3(mat2(0.94, -0.34, 0.34, 0.94) * q / 13000.0, 0.31)) + 0.4 * body(vec3(mat2(0.8, 0.6, -0.6, 0.8) * q / 5300.0 + 0.37, 0.77));
  float th = 0.98 - 0.56 * cover, m = clamp((c - th) / 0.44, 0.0, 1.0);
  if (m <= 0.0) return 0.0;
  // (a heap's top is a dome over its plan, not a cone and not a slab; its sides thin out slowly, so the lumps shape them too)
  float head = 0.16 + 0.84 * m * (2.0 - m);
  return smoothstep(0.0, 0.5, m) * smoothstep(0.0, 0.06, h) * smoothstep(head, head * 0.6, h);
}
// the cloud at p (0 to 1): the shape cut by lumps half a kilometre wide, then (fine) its edges by billows
float dens(vec3 p, bool fine) {
  float b = shape(p);
  if (b <= 0.0) return 0.0;
  float d = b - (1.0 - body(p / 2700.0 + vec3(0.0, churn, 0.0))) * 0.7;
  if (d <= 0.0 || !fine) return max(d, 0.0);
  vec3 n = textureLod(tNoise, p / 1100.0 + vec3(churn * 2.0, 0.0, 0.0), 0.0).gba;
  float cut = (1.0 - (n.r * 0.625 + n.g * 0.25 + n.b * 0.125)) * 0.5;
  return clamp((d - cut) / (1.0 - cut), 0.0, 1.0);
}
// the cloud between p and the sun (its depth): five steps that grow, to 1.8 km
float toSun(vec3 p) {
  float tau = 0.0, s = 70.0, at = 0.0;
  for (int k = 0; k < 5; k++) {
    at += s;
    tau += dens(p + sun * at, false) * s;
    s *= 1.9;
  }
  return tau * THICK;
}`;

/** The map's fragment shader: the march along a texel's direction, `steps` long steps through the layer. */
const frag = (steps: number): string => /* glsl */ `${FRAG_CLOUD}
void main() {
  // the texel's direction, in the field's frame (the wind has turned the field by \`turn\`)
  float az = CLOUD_AZ + (vUv.x - 0.5) * CLOUD_SPAN - turn, el = -log(1.0 - vUv.y * CLOUD_TOP) / CLOUD_UP, ce = cos(el);
  vec3 d = vec3(sin(az) * ce, sin(el), -cos(az) * ce);
  float sy = max(d.y, 1e-3), t0 = BASE / sy, t1 = min(TOP / sy, FAR), clear = 1.0;
  vec3 acc = vec3(0.0);
  if (t0 < FAR) {
    // long steps through the clear air; at a heap, one step back and on in short ones, until the air has been clear for a while
    float ds = (t1 - t0) / float(${steps}), fs = ds / 5.0, jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = t0 + jit * ds;
    int empty = 0;
    bool inside = false, strode = true;
    for (int i = 0; i < ${steps * 3}; i++) {
      if (t > t1 || clear < 0.01) break;
      vec3 p = d * t;
      if (!inside) {
        if (shape(p) > 0.0) {
          inside = true;
          empty = 0;
          if (strode) t = max(t - ds, t0) + fs * jit;
          strode = false;
        } else {
          t += ds;
          strode = true;
        }
        continue;
      }
      float dn = dens(p, true);
      if (dn > 0.0) {
        float a = 1.0 - exp(-dn * THICK * fs), tau = toSun(p);
        // (the light scattered many times in a deep cloud keeps its far side from going black)
        float lit = max(exp(-tau), 0.5 * exp(-0.2 * tau));
        float open = 0.25 + 0.75 * smoothstep(0.0, 0.6, (p.y - BASE) / (TOP - BASE));
        acc += clear * a * vec3(lit, open, 1.0 - exp(-t / AIR));
        clear *= 1.0 - a;
        empty = 0;
      } else if (++empty > 7) {
        inside = false;
      }
      t += fs;
    }
  }
  gl_FragColor = vec4(acc, 1.0 - clear);
}`;

const target = (w: number, h: number): WebGLRenderTarget =>
  new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
  });

/** What the map is drawn for: the clock (s), the sun's direction, the clouds' cover (0 to 1). */
export interface CloudLook {
  clock: number;
  sun: readonly [number, number, number];
  cover: number;
}

export class CloudMap {
  private readonly size: (typeof SIZES)['high'];
  private readonly maps: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly u = {
    tNoise: { value: null as threeTypes.Texture | null },
    sun: { value: new Vector3(0, 1, 0) },
    turn: { value: 0 },
    churn: { value: 0 },
    cover: { value: 0.75 },
  };
  private readonly mat: ShaderMaterial;
  private readonly noiseMat = noiseMaterial();
  private readonly quad: FullScreenQuad;
  private noise: threeTypes.WebGL3DRenderTarget | null = null;
  /** The finished map (its index), the next strip of the other one, the clocks each was drawn for. */
  private done = -1;
  private strip = 0;
  private doneAt = 0;
  private workAt = 0;
  /** The sun the map in work began with. */
  private readonly from = new Vector3(0, 1, 0);
  private canvas: HTMLCanvasElement | null = null;

  constructor(
    low: boolean,
    private readonly strips = STRIPS,
  ) {
    this.size = low ? SIZES.low : SIZES.high;
    const { w, h, steps } = this.size;
    this.maps = [target(w, h), target(w, h)];
    this.mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: frag(steps),
      uniforms: { ...this.u },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  /** What the clouds are drawn with, for `startPassPrograms`: both draw in the first picture. */
  get materials(): ShaderMaterial[] {
    return [this.mat, this.noiseMat];
  }

  /** (a lost context takes the maps and the noise with it: they are drawn again whole) */
  private readonly onRestored = (): void => {
    this.noise?.dispose();
    this.noise = null;
    this.done = -1;
  };

  /** The clock a new map is drawn for, and the field as it stands then. */
  private begin({ clock, sun, cover }: CloudLook): void {
    const turn = WIND * clock,
      c = Math.cos(turn),
      s = Math.sin(turn);
    this.workAt = clock;
    this.strip = 0;
    this.from.set(sun[0], sun[1], sun[2]);
    this.u.turn.value = turn;
    this.u.churn.value = CHURN * clock;
    this.u.cover.value = cover;
    // (at night the heaps' light is the moon's, from high on one side: lit tops, dark bases)
    const k = Math.min(1, Math.max(0, -sun[1] / NIGHT_UNDER)),
      x = sun[0] + (NIGHT_LIGHT[0] - sun[0]) * k,
      y = sun[1] + (NIGHT_LIGHT[1] - sun[1]) * k,
      z = sun[2] + (NIGHT_LIGHT[2] - sun[2]) * k;
    // (the light in the field's frame)
    this.u.sun.value.set(x * c + z * s, y, z * c - x * s).normalize();
  }

  /** Draws the next strip of the map in work. True when that map is full. */
  private drawStrip(r: threeTypes.WebGLRenderer): boolean {
    const { w, h } = this.size,
      t = this.maps[this.done === 0 ? 1 : 0],
      x0 = Math.floor((this.strip * w) / this.strips),
      x1 = Math.floor(((this.strip + 1) * w) / this.strips);
    t.scissor.set(x0, 0, x1 - x0, h);
    t.scissorTest = true;
    r.setRenderTarget(t);
    this.quad.render(r);
    this.strip++;
    return this.strip >= this.strips;
  }

  /**
   * One more strip of the clouds' map, and the finished map with its turn on the sky's uniforms. The first call draws a whole map, so the
   * first picture has its clouds; so does a jump of the look at Medium (`JUMP`), where a map in strips would lag for over 100 draws.
   */
  step(
    r: threeTypes.WebGLRenderer,
    look: CloudLook,
    sky: { tCloud: { value: threeTypes.Texture | null }; cloudTurn: { value: number } },
  ): void {
    if (this.canvas !== r.domElement) {
      this.canvas?.removeEventListener('webglcontextrestored', this.onRestored);
      this.canvas = r.domElement;
      this.canvas.addEventListener('webglcontextrestored', this.onRestored);
    }
    const was = r.getRenderTarget();
    if (!this.noise) {
      this.noise = cloudNoise(r, this.size.noise, this.noiseMat);
      this.u.tNoise.value = this.noise.texture;
    }
    const [sx, sy, sz] = look.sun,
      jump =
        this.strips > STRIPS &&
        (this.from.x * sx + this.from.y * sy + this.from.z * sz < JUMP.cos ||
          Math.abs(look.cover - this.u.cover.value) > JUMP.cover);
    const first = this.done < 0 || jump;
    if (first || this.strip === 0) {
      this.begin(look);
    }
    let full = this.drawStrip(r);
    if (first) {
      while (!full) {
        full = this.drawStrip(r);
      }
    }
    if (full) {
      this.done = this.done === 0 ? 1 : 0;
      this.doneAt = this.workAt;
      this.strip = 0;
    }
    r.setRenderTarget(was);
    sky.tCloud.value = this.maps[this.done === 1 ? 1 : 0].texture;
    sky.cloudTurn.value = WIND * (look.clock - this.doneAt);
  }

  dispose(): void {
    this.canvas?.removeEventListener('webglcontextrestored', this.onRestored);
    this.canvas = null;
    this.noise?.dispose();
    for (const m of this.maps) {
      m.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
    this.quad.dispose();
  }
}
