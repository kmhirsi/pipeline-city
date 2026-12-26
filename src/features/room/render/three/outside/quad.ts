// The window's quad (`view.ts`): it shows the city's picture, each screen pixel its block's average, soft when the eye looks at a thing in
// the room (`focus.ts`), with the glow round the lights and the room's own picture in the glass. To any other camera than the one the
// picture is drawn for it shows the sky's cube.
import { Color, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { lightsAt } from './hourof';
import { WARP_FN } from './warp';

const QUAD_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec2 vPane;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vPane = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** The picture is drawn at up to this many pixels per screen pixel each way (with multisampling on), and the quad averages each block of them. */
export const SUPER = 2;
/** A frame of this many pixels, times the square of the picture's scale, is the most a picture is drawn for: a 1080p frame at `SUPER` is under it. */
const SUPER_PX = 13e6;
/**
 * The picture's pixels per screen pixel each way, for a frame of `fw` by `fh` pixels: `SUPER` up to a 1080p frame, less on a larger one, in
 * steps of a quarter. A 4K frame's pixels are small already, and its picture at `SUPER` is four 1080p pictures to fill on each draw.
 */
export const superFor = (fw: number, fh: number): number => {
  const fits = Math.sqrt(SUPER_PX / Math.max(1, fw * fh));
  return Math.max(1, Math.min(SUPER, Math.floor(fits * 4) / 4));
};

/**
 * The share of the eye's opening the window takes back. Near a part the room's eye opens for the case's shade (`frameEye.ts`), and the day
 * outside would burn to white behind it: the window keeps most of its own level, as a graded shot's does.
 */
const HOLD = 0.72;
/** The window's light for an eye that has opened `gain` times over the room's set one (`glass`: the glass's share of the light). */
export const heldTint = (glass: number, gain?: number): number => glass * (gain === undefined ? 1 : gain ** -HOLD);

/**
 * The night's look, as a graded night shot has it (`night`: its share). The darks go navy: a wall in the dark is a blue shape, never grey or
 * brown, and the warm light stays where the streets are lit. The lights keep more of their colour, and one too bright rolls off toward its
 * own hue, not to a flat white. The window's corners are a little darker, so the eye stays on the skyline.
 */
const NIGHT_LOOK = /* glsl */ `
uniform float night;
const vec3 NAVY = vec3(0.45, 0.85, 1.7);
const float NAVY_UNDER = 0.1, RICH = 0.3, ROLL_AT = 1.4, ROLL = 2.2, EDGE = 0.2;
vec3 nightLook(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // (a dark that is bluer than the navy already, as the sky, keeps its own colour)
  vec3 navy = NAVY * l;
  c = mix(c, vec3(min(c.rg, navy.rg), max(c.b, navy.b)), 0.85 * night * (1.0 - smoothstep(0.0, NAVY_UNDER, l)));
  c = max(mix(vec3(l), c, 1.0 + RICH * night * smoothstep(0.02, 0.25, l)), vec3(0.0));
  float m = max(max(c.r, c.g), max(c.b, 1e-4)), over = max(m - ROLL_AT, 0.0);
  c *= mix(1.0, (ROLL_AT + over / (1.0 + over / ROLL)) / m, night * step(ROLL_AT, m));
  return c * (1.0 - EDGE * night * smoothstep(0.75, 1.42, length(vPane * 2.0 - 1.0)));
}`;
/** The night look's share at an hour: it comes on with the city's lamps. */
export const nightLookAt = (hour: number): number => lightsAt(hour) ** 2;

// the picture's pixel for a screen pixel: at the middle of its block of texels, so the linear filter averages the block in one tap (at `SUPER`
// the corner its four texels share)
const QUAD_FRAG = /* glsl */ `
uniform sampler2D tOut, tSoft, tGlow, tMirror;
uniform samplerCube tEnv;
uniform vec2 off, inv, mirrorPx, toe;
uniform float live, ss, glowK, mirrorK, soft, warped;
uniform vec2 frame;
uniform vec3 tint, glassN;
uniform mat4 mirrorOf;
varying vec3 vWorld;
varying vec2 vPane;
const float CAP = 4.0, GLOW_CAP = 1.2;
// (the night's air scatters a light's blue a little more than its red: the glow over a district of warm windows is not a brown veil)
const vec3 GLOW_AIR = vec3(0.88, 0.97, 1.15);
${NIGHT_LOOK}
${WARP_FN}
/** The room's picture in the glass at this point, blurred a little, as the glass reflects it (little head on, much at a slant). */
vec3 inGlass() {
  vec4 q = mirrorOf * vec4(vWorld, 1.0);
  vec2 u = q.xy / q.w;
  vec3 r = texture2D(tMirror, u).rgb * 0.28;
  r += (texture2D(tMirror, u + mirrorPx * vec2(1.6, 0.4)).rgb + texture2D(tMirror, u + mirrorPx * vec2(-1.6, -0.4)).rgb) * 0.12;
  r += (texture2D(tMirror, u + mirrorPx * vec2(0.5, 1.5)).rgb + texture2D(tMirror, u + mirrorPx * vec2(-0.5, -1.5)).rgb) * 0.12;
  r += (texture2D(tMirror, u + mirrorPx * vec2(1.1, -1.2)).rgb + texture2D(tMirror, u + mirrorPx * vec2(-1.1, 1.2)).rgb) * 0.12;
  r = min(max(r, vec3(0.0)), vec3(CAP));
  // the room's dim things (its walls, the plant) would only veil the city: what shows is its lamps and screens, and the brightest stays a ghost
  float l = max(max(r.r, r.g), r.b);
  r = mix(r, vec3(l), 0.35) * smoothstep(0.02, 0.14, l);
  float s = 1.0 - abs(dot(normalize(vWorld - cameraPosition), glassN));
  r *= min(0.2, 0.09 + 0.91 * s * s * s * s * s) * mirrorK;
  return r / (1.0 + max(max(r.r, r.g), r.b) / 0.1);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - off) * ss * inv;
  // (the picture of an eye a few frames ago, or a few ahead)
  if (live > 0.5 && warped > 0.5) uv = clamp(plateAt(gl_FragCoord.xy / frame * 2.0 - 1.0) * fit, 0.5 * inv, fit - 0.5 * inv);
  vec3 c = live > 0.5 ? texture2D(tOut, uv).rgb : textureCube(tEnv, normalize(vWorld - cameraPosition)).rgb;
  // a bad pixel out there must not reach the room's bloom, which would spread it over the whole frame
  c = min(max(c, vec3(0.0)), vec3(1e3));
  // the city out of the lens's focus (focus.ts): the eye looks at a thing in the room
  if (live > 0.5 && soft > 0.0) c = mix(c, texture2D(tSoft, uv).rgb, soft);
  // (a halo rolls off toward its light's own colour: a sign's glow is never a white patch)
  if (live > 0.5 && glowK > 0.0) {
    vec3 g = texture2D(tGlow, uv).rgb * glowK * GLOW_AIR;
    c += g / (1.0 + max(max(g.r, g.g), g.b) / GLOW_CAP);
  }
  // the grade: under the light toe.x the picture's darks go deeper (by the power toe.y) and its lights stay, so a wall in shade is a dark
  // shape next to a sunlit one, as in a graded shot
  if (live > 0.5 && toe.y > 0.0) c *= pow(clamp(max(max(c.r, c.g), c.b) / toe.x, 1e-4, 1.0), toe.y);
  if (live > 0.5 && toe.y > 0.0 && night > 0.0) c = nightLook(c);
  // the sun's glints off cars and panes held to a glow: the room's bloom would spread a pixel of them over the street
  c *= min(1.0, CAP / max(max(c.r, c.g), max(c.b, 1e-4)));
  c *= tint;
  if (live > 0.5 && mirrorK > 0.0) c += inGlass();
  gl_FragColor = vec4(c, 1.0);
}`;

/** The window's opening, in room units: its middle, its size, the depth of the glass. */
export type WindowRect = readonly [cx: number, cy: number, w: number, h: number, z: number];

const noTexture = (): threeTypes.IUniform<threeTypes.Texture | null> => ({ value: null });

const quadUniforms = (env: threeTypes.Texture, glass: number) => ({
  tOut: noTexture(),
  tEnv: { value: env },
  off: { value: new Vector2() },
  inv: { value: new Vector2(1, 1) },
  live: { value: 0 },
  ss: { value: 1 },
  // the picture seen from another eye than its own (`warp.ts`): on or off, the way to it, its depth, its share of the target, the frame's size
  warped: { value: 0 },
  warp: { value: new Matrix4() },
  tDepth: noTexture(),
  depthK: { value: new Vector3() },
  fit: { value: new Vector2(1, 1) },
  frame: { value: new Vector2(1, 1) },
  tSoft: noTexture(),
  soft: { value: 0 },
  tGlow: noTexture(),
  glowK: { value: 0 },
  toe: { value: new Vector2(1, 0) },
  night: { value: 0 },
  tint: { value: new Color(glass, glass, glass) },
  tMirror: noTexture(),
  mirrorOf: { value: new Matrix4() },
  mirrorK: { value: 0 },
  mirrorPx: { value: new Vector2() },
  glassN: { value: new Vector3(0, 0, 1) },
});

export type QuadMaterial = ShaderMaterial & { uniforms: ReturnType<typeof quadUniforms> };

export type QuadMesh = Mesh<PlaneGeometry, QuadMaterial>;

/** The quad in the window's opening and its material. `env`: the sky's cube; `glass`: the glass's share of the light. */
export function windowQuad(
  [cx, cy, w, h, z]: WindowRect,
  env: threeTypes.Texture,
  glass: number,
): { quad: QuadMaterial; mesh: QuadMesh } {
  const uniforms = quadUniforms(env, glass);
  const quad = Object.assign(new ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: QUAD_FRAG, uniforms }), {
    uniforms,
  });
  const mesh = new Mesh(new PlaneGeometry(w, h), quad);
  mesh.position.set(cx, cy, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // (after what stands before it, so the query in `Sight` sees what hides it)
  mesh.renderOrder = 1;
  return { quad, mesh };
}
