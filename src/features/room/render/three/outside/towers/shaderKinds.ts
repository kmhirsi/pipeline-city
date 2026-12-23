// The facade shader's colour for each other kind (`facade.ts`, after `shaderWall.ts`'s wall): an LED band, a spire in its floodlights, a
// roof and what stands on it (`shaderRoof.ts`), plain metal, a beacon, a lit lantern, a sign.
import { FRAG_ROOF, FRAG_ROOF_LAMPS } from './shaderRoof';

/** The colour chunk's other branches, to its end. */
export const FRAG_KINDS = `} else if (fKind == 5) {
  // a lit band of LEDs: a thin dark line by day, a quiet line of light at night (the north star's night is its warm windows, with no neon
  // outlines: at 2.1 the bands drew every tower's edges in cyan and orange). On a spire's metal (vAux.z) it is that metal by day
  diffuseColor.rgb = mix(vec3(0.04), vec3(0.55, 0.58, 0.6), vAux.z);
  fRough = 0.3;
  fGlow = vColor.rgb * (0.12 + fNight * 0.3) * pow(vWide, 0.6);
} else if (fKind == 9) {
  // a spire in its floodlights: pale metal, bright at its foot where they stand, fading up. vLook: from where, how high
  diffuseColor.rgb = vec3(0.55, 0.58, 0.6);
  fRough = 0.5;
  fGlow = vColor.rgb * (0.12 + 1.5 * exp(-3.0 * clamp((vFW.y - vLook.y) / max(vLook.z, 1.0), 0.0, 1.0))) * fNight;
${FRAG_ROOF}
} else if (fKind == 2) {
  // plain metal and cement, weathered a little
  diffuseColor.rgb *= 0.88 + 0.24 * fNoise(vFW.xz * 0.4 + vFW.y * 0.7);
  fAo = max(fAo, 0.72);
} else if (fKind == 3) {
  diffuseColor.rgb = vColor.rgb;
  // a roof's warning beacon: a slow smooth pulse (3.5 s) on its own phase, never a hard on or off. A small red point, not a field of them
  fGlow = vec3(1.0, 0.06, 0.03) * 1.6 * vWide * mix(0.55, 1.0, 0.5 + 0.5 * sin(6.2831853 * (fTime / 3.5 + vAux.x))) * fNight;
} else if (fKind == 4) {
  // a lit lantern: panes on slim ribs, brightest at the foot where its lamps stand, fading up
  vec2 g = vec2(vFuv.x / vLook.x, (vFuv.y - vLook.y) / 3.0), w = fwidth(g), d = abs(fract(g) - 0.5);
  float pane = mix(smoothstep(0.42 + w.x, 0.42 - w.x, d.x) * smoothstep(0.46 + w.y, 0.46 - w.y, d.y), 0.75, smoothstep(0.15, 0.4, max(w.x, w.y)));
  diffuseColor.rgb = vec3(0.32, 0.34, 0.36);
  fRough = 0.15; fMetal = 0.6;
  fGlow = vColor.rgb * pane * (1.0 + vLook.w) * (0.2 + 0.9 * exp(-3.0 * clamp((vFuv.y - vLook.y) / max(vLook.z, 1.0), 0.0, 1.0))) * fNight;
} else if (fKind == 8) {
  // a sign: its glyphs in a stack or a row, neon tubes on a dark board (a white core, a halo on the board), or dark on a lit box. A few
  // are dead; none stutter (a still eye sees no change). By day they are paint. Far off, their average. vLook: its size, its foot, lit or not (under 0: its case)
  diffuseColor.rgb = vec3(0.022, 0.024, 0.027);
  fRough = 0.45;
  if (vLook.w > -0.5) {
    vec2 sz = vLook.xy, p = vec2(vFuv.x, vFuv.y - vLook.z), pw = fwidth(p);
    float seed = vAux.x, cell = min(sz.x, sz.y), box = vLook.w;
    vec2 cnt = floor(sz / cell + 0.001), q = (p - (sz - cnt * cell) * 0.5) / cell, gid = clamp(floor(q), vec2(0.0), cnt - 1.0), c = (q - gid - 0.15) / 0.7;
    float px = max(pw.x, pw.y) / (cell * 0.7), far = smoothstep(0.12, 0.45, px), d = fGlyph(c, fHash(gid + seed * 1.31));
    float dead = step(0.94, fHash(gid * 3.7 + seed));
    float th = mix(0.05, 0.085, box), tube = mix(smoothstep(th + px, th - px, d), 0.3, far), halo = mix(exp(-d * d * 30.0), 0.55, far) * (1.0 - tube);
    float edge = min(min(p.x, sz.x - p.x), min(p.y, sz.y - p.y)), rim = smoothstep(0.05 - pw.x, 0.05 + pw.x, edge);
    vec3 col = vColor.rgb, neon = (col * 1.75 + vec3(0.22)) * tube * (1.0 - dead) + col * 0.3 * halo * (1.0 - dead);
    vec3 boxed = col * 0.72 * (1.0 - tube) * (0.72 + 0.28 * smoothstep(0.0, cell * 0.5, edge));
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, col * 0.5, tube * (1.0 - dead)), mix(col * 0.62 + 0.1, vec3(0.03), tube), box) * mix(0.3, 1.0, rim);
    fGlow = mix(neon, boxed, box) * rim * fNight * 0.45;
    fRough = mix(0.5, 0.3, box);
  }
}${FRAG_ROOF_LAMPS}`;
