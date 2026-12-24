// The street lamps' light on the ground (`view.ts`): a pool under each lamp along every avenue and street of the grid, painted at night by the
// ground's own materials (the asphalt, the pavements) in the ground's own colour, so the whole city's streets glow in lines to the hills. Near
// the window the pools sit under the lamps `street.ts` stands (`plan.ts`'s `lamps`); far off, where a pool is under a pixel, each row of
// them fades to its average, so the far grid does not shimmer. The shop fronts' coloured light lies along the walls' feet the same way.
import type { Material } from 'three';
import { GRID } from './plan';

/** The lamps' share of their full light (0 by day, 1 at night). */
export interface LampUniforms {
  lampNight: { value: number };
}

/**
 * The pools' light (linear, over the ground's colour) at their middle on a pale ground (the pavements), and the shop fronts' at the wall's
 * foot, as a share of it. `ROAD_K`: on the dark asphalt, which has to glow as a sodium-lit road does; `PAINT_K`: on the road's paint.
 */
const K = 0.8,
  SHOPS = 1.2;
export const ROAD_K = 3.4,
  PAINT_K = 0.8;
/** The road's whole width in the lamps' light between the pools (a share of a pool's middle), and a lamp's own point seen from above (linear). */
const WIDE = 0.34,
  HEAD = 1.8;

const FN = /* glsl */ `
uniform float lampNight;
varying vec3 vLampW;
/** A row of pools along a line: d across from the row, s along it, every S (m), each r round; fw the pixel's size (m). */
float lampRow(float d, float s, float S, float r, float fw) {
  float k = (fract(s / S) - 0.5) * S;
  float one = exp(-(d * d + k * k) / (r * r)), row = exp(-d * d / (r * r)) * r * 1.7725 / S;
  return mix(one, row, smoothstep(0.15 * r, 0.6 * r, fw));
}
/** The shop fronts' light on the pavement: d out from the wall's foot, s along the wall on line n, a colour every 9 m, most warm, some the city's neon, some shut; fw the pixel's size (m). */
vec3 shopRow(float d, float s, float n, float fw) {
  float k = floor(s / 9.0), h = fract(sin(k * 12.9898 + n * 78.233) * 43758.5453), o = fract(h * 91.7);
  vec3 c = h < 0.5 ? vec3(1.0, 0.8, 0.58) : h < 0.64 ? vec3(0.3, 0.8, 1.0) : h < 0.78 ? vec3(1.0, 0.58, 0.2) : h < 0.92 ? vec3(1.0, 0.32, 0.2) : vec3(1.0, 0.26, 0.64);
  return mix(c * step(o, 0.8), vec3(0.8, 0.56, 0.4), smoothstep(1.5, 6.0, fw)) * step(0.0, d) * exp(-max(d, 0.0) / 2.6);
}
/** A lamp's own point at its pole's foot (its head hides its lens from above), o (m) from the pixel: half a metre round, and never under a few pixels (inv: metres to pixels), so a far lamp is still a point; gone where the row's lamps (S apart along e) meet in a pixel. */
float lampHead(vec2 o, mat2 inv, vec2 e, float S) {
  vec2 p = inv * o;
  return exp(-min(dot(o, o) / 0.3, dot(p, p) / 6.0)) * smoothstep(4.0, 9.0, length(inv * e) * S);
}
/** A painted line d (m) off the pixel, seen from far (ppm: pixels a metre across it): a pixel wide where the road's own paint (\`roadpaint.ts\`) is under a pixel, gone where the lanes meet in one. */
float laneLine(float d, float ppm) {
  float p = d * ppm;
  return exp(-min(d * d / 0.012, p * p / 2.5)) * (1.0 - smoothstep(1.5, 3.0, 0.14 * ppm)) * smoothstep(0.8, 1.6, ppm);
}
/** The lamps' light at a ground point w: the avenues' rows each side of the middle, the streets', and the shops' along the walls; in a, the lamps' own points. */
vec4 lampLight(vec3 w) {
  float fw = length(fwidth(w.xz));
  float ax = w.x - ${GRID.av0.toFixed(1)}, i = floor(ax / ${GRID.px.toFixed(1)} + 0.5), dx = abs(ax - i * ${GRID.px.toFixed(1)});
  float sz = -w.z - ${(GRID.street / 2).toFixed(1)}, j = floor(sz / ${GRID.pz.toFixed(1)} + 0.5), dz = abs(sz - j * ${GRID.pz.toFixed(1)});
  float a = lampRow(dx - 9.3, w.z + 44.0, 28.0, 7.5, fw), b = lampRow(dz - 5.3, w.x + 475.0, 30.0, 6.5, fw);
  // the road's whole width takes the lamps' light, so a far avenue is one warm line between its blocks
  float wide = exp(-dx * dx / 150.0) + exp(-dz * dz / 80.0);
  vec2 gx = dFdx(w.xz), gy = dFdy(w.xz);
  float det = gx.x * gy.y - gx.y * gy.x;
  mat2 inv = mat2(gy.y, -gx.y, -gy.x, gx.x) / (abs(det) > 1e-9 ? det : 1e-9);
  float heads = lampHead(vec2(sign(ax - i * ${GRID.px.toFixed(1)}) * (dx - 11.5), (fract((w.z + 44.0) / 28.0) - 0.5) * 28.0), inv, vec2(0.0, 1.0), 28.0)
    + lampHead(vec2((fract((w.x + 475.0) / 30.0) - 0.5) * 30.0, -sign(sz - j * ${GRID.pz.toFixed(1)}) * (dz - 7.5)), inv, vec2(1.0, 0.0), 30.0);
  // the lanes' paint in the lamps' light: an avenue's centre line, its lanes' dashes and its parking's lines, a street's centre dashes
  float pa = length(inv * vec2(1.0, 0.0)), ps = length(inv * vec2(0.0, 1.0));
  float lanes = laneLine(dx, pa) + 0.4 * laneLine(dx - 3.8, pa) + 0.7 * laneLine(dx - 7.5, pa) + 0.4 * laneLine(dz, ps) * step(${(GRID.avenue / 2).toFixed(1)}, dx);
  float lit = (a + b + wide * ${WIDE.toFixed(2)}) * (1.0 + 2.2 * lanes);
  vec3 shops = shopRow(${(GRID.avenue / 2).toFixed(1)} - dx, w.z, i * 2.0 + sign(ax - i * ${GRID.px.toFixed(1)}), fw) + shopRow(${(GRID.street / 2).toFixed(1)} - dz, w.x, j * 2.0 + sign(sz - j * ${GRID.pz.toFixed(1)}) + 0.5, fw);
  return vec4(vec3(1.0, 0.52, 0.18) * lit + shops * ${SHOPS.toFixed(2)}, heads) * lampNight;
}`;

/** Give a ground material the lamps' pools at night, `k` at their middle (its own `onBeforeCompile` still runs first). */
export function withLampLight(m: Material, u: LampUniforms, k = K): void {
  const prev = m.onBeforeCompile.bind(m),
    key = `${m.customProgramCacheKey()}|lamps${k}`;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms['lampNight'] = u.lampNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLampW;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLampW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FN}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n vec4 lampL = lampLight(vLampW);\ntotalEmissiveRadiance += diffuseColor.rgb * lampL.rgb * ${k.toFixed(2)} + vec3(1.0, 0.7, 0.36) * lampL.a * ${HEAD.toFixed(2)};`,
      );
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
}
