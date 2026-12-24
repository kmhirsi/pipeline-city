// The facade shader's colour for each other kind (`facade.ts`, after `shaderWall.ts`'s wall): an LED band, a spire in its floodlights, a
// roof and what stands on it (`shaderRoof.ts`), plain metal, a beacon, a lit lantern, a sign (`shaderSign.ts`).
import { FRAG_ROOF, FRAG_ROOF_LAMPS } from './shaderRoof';
import { FRAG_SIGN } from './shaderSign';

/** The colour chunk's other branches, to its end. */
export const FRAG_KINDS = `} else if (fKind == 5) {
  // a lit band of LEDs: a thin dark line by day, a thin line of light at night along a roof's edge or up a corner (the night is its warm
  // windows first: at 2.1 the bands drew every tower's edges in cyan and orange). On a spire's metal (vAux.z) it is that metal by day
  diffuseColor.rgb = mix(vec3(0.04), vec3(0.55, 0.58, 0.6), vAux.z);
  fRough = 0.3;
  fGlow = vColor.rgb * (0.12 + fNight * 0.55) * pow(vWide, 0.6);
} else if (fKind == 9) {
  // a spire in its floodlights: pale metal, bright at its foot where they stand, fading up. vLook: from where, how high. Its panels' joints
  // (1.5 m up) take less of the light, and each panel a little of its own, while a pixel shows them: lit metal, not a flat fill
  float fj = vFW.y / 1.5, fjw = fwidth(fj);
  float fPanel = mix((1.0 - 0.45 * smoothstep(0.45 - fjw, 0.45 + fjw, abs(fract(fj) - 0.5))) * (0.86 + 0.28 * fHash(vec2(floor(fj), 3.7))), 0.95, smoothstep(0.2, 0.6, fjw));
  diffuseColor.rgb = vec3(0.55, 0.58, 0.6);
  fRough = 0.5;
  fGlow = vColor.rgb * fPanel * (0.12 + 1.5 * exp(-3.0 * clamp((vFW.y - vLook.y) / max(vLook.z, 1.0), 0.0, 1.0))) * fNight;
${FRAG_ROOF}
} else if (fKind == 2) {
  // plain metal and cement, weathered a little
  diffuseColor.rgb *= 0.88 + 0.24 * fNoise(vFW.xz * 0.4 + vFW.y * 0.7);
  fAo = max(fAo, 0.72);
} else if (fKind == 3) {
  diffuseColor.rgb = vColor.rgb;
  // a roof's warning beacon: a slow smooth pulse (3.5 s) on its own phase, never a hard on or off. A small red point, not a field of them
  fGlow = vec3(1.0, 0.06, 0.03) * 1.2 * vWide * mix(0.55, 1.0, 0.5 + 0.5 * sin(6.2831853 * (fTime / 3.5 + vAux.x))) * fNight;
} else if (fKind == 4) {
  // a lit lantern: panes on slim ribs, brightest at the foot where its lamps stand, fading up. Its frame holds far off, where a pane is
  // under a pixel: a pier each three panes, a floor's dark edge each two rows (with none it was a flat panel of one colour). Where it is
  // brightest its light pales toward white: a lamp's light, not a paint
  vec2 g = vec2(vFuv.x / vLook.x, (vFuv.y - vLook.y) / 3.0), w = fwidth(g), d = abs(fract(g) - 0.5);
  float pane = mix(smoothstep(0.42 + w.x, 0.42 - w.x, d.x) * smoothstep(0.46 + w.y, 0.46 - w.y, d.y), 0.75, smoothstep(0.15, 0.4, max(w.x, w.y)));
  vec2 gb = g / vec2(3.0, 2.0), wb = fwidth(gb), db = abs(fract(gb) - 0.5);
  float bay = mix(smoothstep(0.455 + wb.x, 0.455 - wb.x, db.x) * smoothstep(0.42 + wb.y, 0.42 - wb.y, db.y), 0.76, smoothstep(0.2, 0.55, max(wb.x, wb.y)));
  float lUp = exp(-3.0 * clamp((vFuv.y - vLook.y) / max(vLook.z, 1.0), 0.0, 1.0));
  diffuseColor.rgb = vec3(0.32, 0.34, 0.36);
  fRough = 0.15; fMetal = 0.6;
  fGlow = mix(vColor.rgb, vec3(max(vColor.r, max(vColor.g, vColor.b))), 0.45 * lUp * lUp) * pane * (0.25 + 0.75 * bay) * (1.0 + vLook.w) * (0.16 + 0.94 * lUp) * fNight;
${FRAG_SIGN}}${FRAG_ROOF_LAMPS}`;
