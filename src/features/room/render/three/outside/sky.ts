// The sky over the street (`view.ts`): a dome round the camera, behind all else, whose shader paints the hour's sky. The horizon's colour low down
// and the zenith's overhead (`hourof.ts`), at the ember hour bands of ember, rose and violet under a deep blue, brightest toward the sun with the
// earth's shadow opposite it; the sun's wide glow and its disc, heaped clouds (`skyclouds.ts`, read from their map) under thin high streaks (white
// with a grey base at noon, tan and mauve under a low sun) that drift, lit from the sun's side, or from below at dusk and by the city at night, the
// moon's face and the stars, a few far aircraft's lights, the city's glow low in the sky. The window sees the sky's lowest 20 degrees: the
// pale air of the horizon, the blue deepening over it; under a low sun a gold horizon, bright toward the sun and quiet away from it. Under the horizon it
// is the land's haze. A small copy of the dome is what the view's environment sees (its sky light). The moon moves with the hour (`moonDir`,
// set by `view.ts`): it rises in the east in the evening, is over the town near midnight and low in the west at dawn.
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { SEG } from '@/core/render/three/geometry';
import { FRAG_CLOUDS, FRAG_HEAP } from './skyclouds';
import { NOISE_PERIOD, skyNoise } from './skynoise';

/** The warm hour's sky low down (linear): the ember toward the sun, and the earth's shadow away from it. `view.ts` gives the haze the same. */
const EMBER = new Color(0.95, 0.33, 0.09);
export const EARTH_SHADOW = new Color(0.13, 0.1, 0.18);
const vec = (c: Color): string => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  // (at the far plane: it shows only where nothing else was drawn)
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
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
uniform vec3 top, hor, mid, ground, sunDir, sunCol, moonDir, glow, mist;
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

/** The start of `main`: the sky's gradient, the warm hour's bands, the sun's glow and the haze under the horizon. */
const FRAG_SKY = /* glsl */ `

void main() {
  vec3 d = normalize(vDir);
  float e = d.y, cs = max(dot(d, sunDir), 0.0), up = smoothstep(-0.12, 0.03, sunDir.y);
  // the sky: the horizon's colour low down, the zenith's overhead
  // (the air's white is a thin band over the roofs, a clear light blue over it, and the blue deepens slowly: the window sees the sky's lowest 20 degrees)
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sunDir.xz + 1e-4)), near = side * side;
  float hi = max(e, 0.0);
  // the gold hour, while the sun is low (deep night: the stars and the moon only): the warm light is the low air's, so the sky goes to its
  // dusty blue a few degrees up, and the window, which sees only its lowest part, has that cool colour over the warm one
  float lowSun = (1.0 - smoothstep(0.3, 0.6, sunDir.y)) * up, deep = smoothstep(0.75, 1.0, night);
  vec3 c = mix(mix(hor, mid, smoothstep(0.0, mix(0.17, 0.1, lowSun), e)), top, 1.0 - exp(-hi * mix(2.4, 2.8, lowSun)));
  // toward the sun the horizon's colour stands higher, and brighter
  c = mix(c, hor * 1.4, lowSun * min(1.0, 0.1 + 1.6 * near) * exp(-hi * 8.0));
  c += sunCol * lowSun * 3.0 * near * near * exp(-hi * 3.0);
  // and away from it the sky is dimmer and cooler: the picture has a bright side and a quiet one
  c = mix(c, c * 0.56 + top * 0.14, lowSun * (1.0 - smoothstep(0.0, 0.5, near)));
  // the warm hour: the low sun's light crossing the air in bands, ember on the horizon, then rose, violet and a deep blue overhead. Toward the
  // sun they burn; away from it the earth's shadow lies blue on the horizon under a pink belt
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
  c += glow * exp(-max(e, 0.0) * 13.0) + mist * exp(-max(e, 0.0) * 34.0) + NIGHT_BAND * deep * exp(-hi * 11.0) * step(0.0, e);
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
  // (few and faint low down, where the city's glow hides them)
  if (h > 0.9972 && e > 0.04) c += vec3(0.9, 0.94, 1.0) * smoothstep(0.3, 0.0, length(fract(sp) - 0.5)) * deep * (1.0 - veil) * (0.25 + 0.95 * smoothstep(0.05, 0.4, e));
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
  // (its alpha: endlessly far, \`away.ts\`)
  gl_FragColor = vec4(c, 0.0);
}`;

/** The sky's fragment shader. `fbm` is the cloud and moon-sea noise: the live one at High, the baked map's at Low. */
const frag = (fbm: string): string =>
  `${FRAG_HEAD}${fbm}${FRAG_HEAP}${FRAG_SKY}${FRAG_CLOUDS}${FRAG_MOON}${FRAG_STARS}`;

/** The sky's uniforms: its colours (linear), the sun's direction and its light, the moon's direction, the city's glow low down and the mist's over the roofs, the night's share, the clock, the clouds' cover, the warm hour's share and its brightness. */
export interface SkyUniforms {
  top: { value: Color };
  hor: { value: Color };
  mid: { value: Color };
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
  /** The heaps' map and how far the wind has turned them since it was drawn (`cloudmap.ts` sets both). */
  tCloud: { value: threeTypes.Texture | null };
  cloudTurn: { value: number };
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
    mid: { value: new Color() },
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
    tCloud: { value: null },
    cloudTurn: { value: 0 },
  };
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: skyFragment(low),
    uniforms: { ...uniforms, ...(low ? { tNoise: { value: skyNoise() } } : {}) },
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
}

/**
 * The dome, `radius` round its middle (set it on the camera). It is drawn after the city's solid things and only where none of them stands:
 * the sky's shader is the dearest a pixel, and the town hides most of the sky.
 */
export function skyDome(mat: ShaderMaterial, radius: number): Mesh {
  const m = new Mesh(new SphereGeometry(radius, SEG.wideDisc, SEG.skyRings), mat);
  m.renderOrder = 1;
  m.frustumCulled = false;
  return m;
}
