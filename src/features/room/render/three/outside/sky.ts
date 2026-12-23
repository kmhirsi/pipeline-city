// The sky over the street (`view.ts`): a dome round the camera, drawn first, whose shader paints the hour's sky. The horizon's colour low down
// and the zenith's overhead (`skyAt`), at the warm hour bands of ember, rose and violet under a deep blue, brightest toward the sun with the
// earth's shadow opposite it; the sun's wide glow and its disc, three rows of heaped clouds (round puffs on a flat base, white with a shaded
// base at noon, peach and mauve under a low sun) that drift, lit from the sun's side, or from below at dusk and by the city at night, the
// moon's face and the stars, a few far aircraft's lights, the city's glow low in the sky. The window sees only the sky's lowest 12 degrees:
// the gradient reaches the zenith's colour there. The colours are `SKY_K` times the table's (`hour.ts`). Under the horizon it
// is the land's haze. A small copy of the dome is what the view's environment sees (its sky light). The moon moves with the hour (`moonDir`,
// set by `view.ts`): it rises in the east in the evening, is over the town near midnight and low in the west at dawn.
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { NOISE_PERIOD, skyNoise } from './skynoise';

/** The warm hour's sky low down (linear): the ember toward the sun, and the earth's shadow away from it. `view.ts` gives the haze the same. */
const EMBER = new Color(0.95, 0.33, 0.09);
export const EARTH_SHADOW = new Color(0.13, 0.1, 0.18);
const vec = (c: Color): string => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** The live fbm (High): five octaves of value noise per call. */
const LIVE_FBM = `float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}`;
/** Low's fbm: one texture read of the baked map (`skynoise.ts`), `NOISE_PERIOD` units to a repeat. */
const LOW_FBM = `uniform sampler2D tNoise;
float fbm(vec2 p) { return texture2D(tNoise, p * ${(1 / NOISE_PERIOD).toFixed(6)}).r; }`;

/** The fragment shader's uniforms and noise, ahead of the fbm. */
const FRAG_HEAD = /* glsl */ `
uniform vec3 top, hor, ground, sunDir, sunCol, moonDir, glow, mist;
uniform float night, time, clouds, dusk, duskK;
varying vec3 vDir;
const vec3 MOON_COL = vec3(1.0, 0.9, 0.76);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/**
 * One row of heaped clouds, seen from the side as a far cumulus is: a flat base at height `r.x` (the ray's y), `r.z` cells to a radian
 * along the row, a heap in `r.y` of the cells (times `clouds`). A heap is five round puffs that stand on the base, big in its middle and
 * small at its ends; the fbm frays their edge. Returns its cover; `lit` is the light on the puffs' round faces (the near ones' blended, so
 * two puffs meet in a soft crease, not a line), the sun up and to `sunSide` (+1: to the right): the top and that flank bright, the base and
 * the far flank in shade.
 */
const FRAG_HEAP = /* glsl */ `
float heap(vec2 q, vec3 r, float seed, float sunSide, out float lit) {
  vec2 p = vec2(q.x, q.y - r.x) * r.z;
  vec3 acc = vec3(0.0);
  float cell = floor(p.x), d = 1e3;
  lit = 0.0;
  for (int i = -1; i <= 1; i++) {
    float id = cell + float(i);
    if (hash(vec2(id, seed)) > clouds * r.y) continue;
    float cx = id + 0.5 + (hash(vec2(id, seed + 1.0)) - 0.5) * 0.4, w = 0.3 + 0.26 * hash(vec2(id, seed + 2.0));
    for (int k = 0; k < 5; k++) {
      float t = float(k) * 0.4 - 0.8, j = hash(vec2(id + float(k) * 7.3, seed + 3.0));
      float rad = w * (0.62 - 0.36 * t * t) * (0.7 + 0.5 * j);
      vec2 v = p - vec2(cx + t * w + (j - 0.5) * 0.1, rad * (0.3 + 0.5 * hash(vec2(id + float(k) * 3.1, seed + 4.0))));
      float s = length(v) - rad;
      acc += vec3(v / rad, 1.0) * exp(-9.0 * s / w);
      d = min(d, s);
    }
  }
  if (d > 0.3) return 0.0;
  vec2 n = acc.xy / acc.z;
  float puff = fbm(p * 4.0 + seed);
  d += (puff - 0.5) * 0.14;
  float face = n.x * sunSide * 0.4 + n.y * 0.72 + sqrt(max(1.0 - dot(n, n), 0.0)) * 0.3;
  lit = clamp(0.42 + 0.6 * face - 0.4 * smoothstep(0.24, 0.0, p.y) + (puff - 0.5) * 0.5, 0.0, 1.0);
  return smoothstep(0.03, -0.05, d) * smoothstep(-0.05, 0.04, p.y + (puff - 0.5) * 0.08);
}
`;

/** The start of `main`: the sky's gradient, the warm hour's bands, the sun's glow and the haze under the horizon. */
const FRAG_SKY = /* glsl */ `

void main() {
  vec3 d = normalize(vDir);
  float e = d.y, cs = max(dot(d, sunDir), 0.0), up = smoothstep(-0.12, 0.03, sunDir.y);
  // the sky: the horizon's colour low down, the zenith's overhead
  // (the window sees the sky's lowest 12 degrees only: the blue deepens within them, as the north star's sky does)
  vec3 c = mix(hor, top, pow(clamp(e / 0.2, 0.0, 1.0), 0.7));
  // the warm hour: the low sun's light crossing the air in bands, ember on the horizon, then rose, violet and a deep blue overhead. Toward the
  // sun they burn; away from it the earth's shadow lies blue on the horizon under a pink belt
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sunDir.xz + 1e-4)), near = side * side;
  float hi = max(e, 0.0);
  // the gold hour: while the sun is low its side of the sky is the horizon's colour far up, and brighter (deep night: the stars and the moon only)
  float lowSun = (1.0 - smoothstep(0.3, 0.6, sunDir.y)) * up, deep = smoothstep(0.75, 1.0, night);
  c = mix(c, hor * 1.15, lowSun * min(1.0, 0.05 + 1.2 * near) * exp(-hi * 0.8));
  vec3 band = mix(${vec(EARTH_SHADOW)}, ${vec(EMBER)}, near);
  band = mix(band, mix(vec3(0.3, 0.14, 0.2), vec3(0.62, 0.19, 0.15), near), smoothstep(0.0, 0.045, hi));
  band = mix(band, mix(vec3(0.1, 0.075, 0.2), vec3(0.17, 0.08, 0.21), near), smoothstep(0.03, 0.125, hi));
  band = mix(band, vec3(0.016, 0.034, 0.125), smoothstep(0.09, 0.36, hi));
  c = mix(c, band * duskK, dusk);
  // the sun's glow: wide and stronger low down, where its light crosses more air; then a tight one round it
  c += sunCol * ((0.16 + 0.5 * lowSun) * pow(cs, 4.0) * (1.0 + 2.5 * (1.0 - clamp(e * 4.0, 0.0, 1.0))) + 0.6 * pow(cs, 90.0)) * up;
  float disc = smoothstep(0.99986, 0.99993, cs);
  // under the horizon: the haze over the land; at night the city's light in the low air, on the sky and on the haze, the mist's light just over the roofs
  c = mix(c, ground, smoothstep(0.0, -0.07, e));
  c += glow * exp(-max(e, 0.0) * 13.0) + mist * exp(-max(e, 0.0) * 34.0);
`;

/** The clouds, which also veil the sun's disc. */
const FRAG_CLOUDS = /* glsl */ `  // clouds: three rows of heaped cumulus over the town, the far row small and low over the roofs, the near one big and high (\`heap\`); they
  // drift with the wind, the near row fastest. A heap is white in the sun on its top and its flank toward it, a pale blue at its flat base; a
  // far one takes the air's colour
  float veil = 0.0, cm = max(dot(d, moonDir), 0.0);
  if (e > 0.0) {
    float az = atan(d.x, -d.z), sunSide = sin(atan(sunDir.x, -sunDir.z) - az) > 0.0 ? 1.0 : -1.0;
    float l0 = 0.0, l1 = 0.0, l2 = 0.0;
    float c0 = e < 0.12 ? heap(vec2(az + time * 0.0005, e), vec3(0.045, 0.7, 13.0), 3.1, sunSide, l0) : 0.0;
    float c1 = e > 0.08 && e < 0.25 ? heap(vec2(az + time * 0.0008, e), vec3(0.105, 0.6, 6.5), 17.7, sunSide, l1) : 0.0;
    float c2 = e > 0.15 ? heap(vec2(az + time * 0.0012, e), vec3(0.19, 0.55, 3.6), 41.3, sunSide, l2) : 0.0;
    float w0 = c0 * (1.0 - c1) * (1.0 - c2), w1 = c1 * (1.0 - c2);
    float cover = (w0 + w1 + c2) * smoothstep(0.0, 0.05, e), all = max(w0 + w1 + c2, 1e-3);
    float lit = clamp((l0 * w0 + l1 * w1 + l2 * c2) / all, 0.0, 1.0), far = (w0 * 0.55 + w1 * 0.25) / all;
    // in shade a cloud is the sky's light on white: the air's blue with the sun's colour in it, never a dark grey
    vec3 shade = hor * 0.2 + top * 0.5 + sunCol * 0.3 + dot(hor, vec3(0.2126, 0.7152, 0.0722)) * 0.15 + vec3(0.012, 0.014, 0.02) * night;
    // (under a low sun a cloud's shade is a mauve grey, darker than the gold sky behind it; only its flank toward the sun is lit, a strong peach)
    shade = mix(shade, top * 0.62 + hor * 0.06, lowSun * 0.8);
    vec3 sunny = sunCol * 2.7 * mix(vec3(1.0), vec3(1.05, 0.72, 0.75), lowSun) + hor * 0.12;
    vec3 cc = mix(shade, sunny, smoothstep(0.25 + 0.15 * lowSun, 0.75 + 0.3 * lowSun, lit) * (0.3 + 0.7 * up));
    cc = mix(cc, hor * (1.0 + 0.5 * up), far);
    cc += sunCol * pow(cs, 10.0) * (1.0 - cover) * 1.2 * up;
    // at the ember hour the low sun lights them from below: hot coral toward it and low down, rose further off, their tops dark against the blue
    vec3 lowLit = mix(vec3(0.34, 0.13, 0.19), vec3(1.5, 0.48, 0.17), near) * (0.25 + 0.75 * exp(-hi * 3.0));
    cc = mix(cc, mix(vec3(0.05, 0.05, 0.11), lowLit, 0.25 + 0.75 * lit) * duskK, dusk);
    // at night the city's light falls on them from below, stronger where they lie low over it
    cc += (glow * 2.2 + mist * 0.4) * (0.5 + 0.6 * lit) * exp(-hi * 8.0);
    // near the moon a cloud takes its silver
    cc += MOON_COL * (0.07 * pow(cm, 1400.0) + 0.012 * pow(cm, 120.0)) * deep;
    c = mix(c, cc, cover);
    disc *= 1.0 - cover;
    veil = cover;
  }
`;

/** The sun's disc and the moon. */
const FRAG_MOON = /* glsl */ `  c += sunCol * disc * 24.0 * up;
  // the moon: a gibbous face low over the town, warm from the air it shines through, its dark seas and pale highlands under a soft halo. A cloud
  // veils it. Its night side is the sky's
  c += MOON_COL * (pow(cm, 2500.0) * 0.05 + pow(cm, 240.0) * 0.012) * deep * (1.0 - 0.6 * veil);
  vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir)), my = cross(moonDir, mx);
  vec2 mq = vec2(dot(d, mx), dot(d, my)) / 0.0066;
  float mr = dot(mq, mq);
  if (mr < 1.0 && dot(d, moonDir) > 0.0) {
    vec3 mn = vec3(mq, sqrt(1.0 - mr));
    float seas = smoothstep(0.42, 0.6, fbm(mq * 1.5 + vec2(3.1, 7.7))), land = 0.5 + 0.5 * noise(mq * 9.0 + 4.2);
    float lit = smoothstep(-0.02, 0.2, dot(mn, normalize(vec3(-0.42, -0.26, 0.87))));
    vec3 face = MOON_COL * (0.62 - 0.26 * seas + 0.12 * land * (1.0 - seas)) * (0.65 + 0.35 * mn.z);
    c = mix(c, c * 0.4 + face * 0.85, smoothstep(1.0, 0.92, mr) * lit * deep * (1.0 - 0.6 * veil));
  }
`;

/** The stars and the aircraft, and the end of `main`. */
const FRAG_STARS = /* glsl */ `  // the stars
  vec3 sp = d * 380.0, cell = floor(sp);
  float h = hash3(cell);
  // steady: a star does not twinkle with the clock (a still eye sees no change)
  if (h > 0.996 && e > 0.04) c += vec3(0.9, 0.94, 1.0) * smoothstep(0.3, 0.0, length(fract(sp) - 0.5)) * deep * (1.0 - veil) * 1.6;
  // aircraft far off, each on its own line and its own long clock: a steady red or green light and a white strobe. Small, so they show only at night
  for (int k = 0; k < 3; k++) {
    float fk = float(k), span = 170.0 + 70.0 * fk, u = fract(time / span + fk * 0.37);
    float az = -0.95 + 1.9 * (mod(fk, 2.0) < 0.5 ? u : 1.0 - u) + 0.3 * fk, ee = 0.05 + 0.055 * fk + 0.03 * u;
    vec3 ad = normalize(vec3(sin(az), ee, -cos(az)));
    // the strobe: each flash rises and falls over at least 150 ms (0.12 of the 1.3 s period each way), no hard edge
    float bp = fract(time / 1.3 + fk * 0.31);
    float blink = (smoothstep(0.0, 0.12, bp) * smoothstep(0.24, 0.12, bp) + 0.6 * smoothstep(0.1, 0.22, bp) * smoothstep(0.34, 0.22, bp));
    float ar = length(d - ad);
    c += ((fk == 1.0 ? vec3(0.3, 1.0, 0.45) : vec3(1.0, 0.18, 0.1)) * 0.75 * smoothstep(0.0012, 0.0003, ar) + vec3(1.0, 0.97, 0.9) * 2.2 * blink * smoothstep(0.0016, 0.0002, ar)) * night * step(0.0, e);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/** The sky's fragment shader. `fbm` is the cloud and moon-sea noise: the live one at High, the baked map's at Low. */
const frag = (fbm: string): string =>
  `${FRAG_HEAD}${fbm}${FRAG_HEAP}${FRAG_SKY}${FRAG_CLOUDS}${FRAG_MOON}${FRAG_STARS}`;

/** The sky's uniforms: its colours (linear), the sun's direction and its light, the moon's direction, the city's glow low down and the mist's over the roofs, the night's share, the clock, the clouds' cover, the warm hour's share and its brightness. */
export interface SkyUniforms {
  top: { value: Color };
  hor: { value: Color };
  ground: { value: Color };
  sunDir: { value: Vector3 };
  sunCol: { value: Color };
  moonDir: { value: Vector3 };
  glow: { value: Color };
  mist: { value: Color };
  night: { value: number };
  time: { value: number };
  clouds: { value: number };
  dusk: { value: number };
  duskK: { value: number };
}

/** Whether a material's uniforms are the dome's. */
export const isSkyUniforms = (u: object): u is SkyUniforms => 'top' in u && 'duskK' in u;
/** A sky dome's uniforms, checked. */
export function skyUniformsOf(u: object): SkyUniforms {
  if (!isSkyUniforms(u)) {
    throw new Error('the sky dome has no sky uniforms');
  }
  return u;
}

/**
 * The moon's night (hours; past midnight they count on from 24): it rises in the east at `MOON_RISE` and sets in the west at `MOON_SET`.
 * Its side to side (radians from north, east positive) and its height at the top of its arc.
 */
const MOON_RISE = 18,
  MOON_SET = 32;
const MOON_EAST = 0.6,
  MOON_WEST = -0.308,
  MOON_HIGH = 0.122;

/**
 * Where the moon is at an hour (north is -z, east +x). Its path is drawn for the window, not the sky's real one, which would take it behind
 * the room: it rises in the east, crosses the north low over the town, highest past midnight, and is low in the west at dawn. It moves
 * fastest just after it rises. Under the horizon outside its night.
 */
export function moonDir(hour: number): Vector3 {
  const h = hour < 12 ? hour + 24 : hour,
    u = Math.min(1, Math.max(0, (h - MOON_RISE) / (MOON_SET - MOON_RISE)));
  const az = MOON_EAST + (MOON_WEST - MOON_EAST) * (1 - (1 - u) ** 2.75);
  const el = u > 0 && u < 1 ? MOON_HIGH * Math.sqrt(Math.sin(u * Math.PI)) : -0.2;
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

/** The fragment shader text: High's (`low` false, the live fbm) or Low's (the baked map). */
export const skyFragment = (low: boolean): string => frag(low ? LOW_FBM : LIVE_FBM);

/**
 * The sky's material. High (`low` false): the live fbm, as before. Low: the same shader, its cloud and moon-sea noise read from the baked
 * map (`skynoise.ts`), which is shared, so no pass of five octaves runs per pixel. Everything else is live at both.
 */
export function skyMaterial(low = false): ShaderMaterial {
  const uniforms: SkyUniforms = {
    top: { value: new Color() },
    hor: { value: new Color() },
    ground: { value: new Color() },
    sunDir: { value: new Vector3(0, 1, 0) },
    sunCol: { value: new Color() },
    moonDir: { value: moonDir(23) },
    glow: { value: new Color() },
    mist: { value: new Color() },
    night: { value: 0 },
    time: { value: 0 },
    clouds: { value: 0.75 },
    dusk: { value: 0 },
    duskK: { value: 1 },
  };
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: skyFragment(low),
    uniforms: { ...uniforms, ...(low ? { tNoise: { value: skyNoise() } } : {}) },
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
}

/** The dome, `radius` round its middle (set it on the camera), drawn before all else. */
export function skyDome(mat: ShaderMaterial, radius: number): Mesh {
  const m = new Mesh(new SphereGeometry(radius, SEG.wideDisc, SEG.skyRings), mat);
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}
