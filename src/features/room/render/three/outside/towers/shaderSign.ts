// The facade shader's sign (`shaderKinds.ts` puts it in, `facade.ts` its helper): a board's print from the signs' picture (`signatlas.ts`),
// a brand's mark and word on its field. A lit box is an LED wall or a backlit print, a dark board has letters of light with a halo.

/** The fragment shader's sign helper, after the facade's own (`shaderLib.ts`). */
export const FRAG_SIGN_LIB = `
uniform sampler2D fSigns;
/**
 * A sign's print at p on its board of size sz (m), for its brand: the picture's wide row on a long board (said again along a very long
 * one), its block on a billboard, its stack on a blade, set in the board's middle. Its ink, its second ink, and the ink blurred (a halo).
 */
vec3 fSignArt(vec2 p, vec2 sz, float brand) {
  float a = sz.x / sz.y, lay = a > 2.8 ? 0.0 : a > 0.75 ? 1.0 : 2.0, ca = lay < 0.5 ? 4.0 : lay < 1.5 ? 2.0 : 0.25;
  float n = lay < 0.5 ? max(1.0, floor(a / 5.0)) : 1.0, id = floor(brand + 0.5);
  vec2 tile = vec2(sz.x / n, sz.y), pt = vec2(mod(p.x, tile.x), p.y);
  float s = min(tile.x / ca, tile.y) * 0.92;
  // (the picture's cells, as signatlas.ts lays them: wide ones four across, blocks five across under them, the stacks in a row at its foot)
  vec2 q = (pt - tile * 0.5) / vec2(s * ca, s) + 0.5, cell = lay < 0.5 ? vec2(0.25, 0.0625) : lay < 1.5 ? vec2(0.1875, 0.09375) : vec2(0.0390625, 0.15625);
  float across = lay < 0.5 ? 4.0 : lay < 1.5 ? 5.0 : 99.0, col = mod(id, across), row = floor(id / across), top = lay < 0.5 ? 0.0 : lay < 1.5 ? 0.375 : 0.84375;
  vec2 uv = vec2((col + q.x) * cell.x, 1.0 - top - (row + 1.0 - q.y) * cell.y), g = cell / vec2(s * ca, s);
  vec2 ins = step(vec2(0.0), q) * step(q, vec2(1.0)), dx = dFdx(p) * g, dy = dFdy(p) * g;
  vec2 art = textureGrad(fSigns, uv, dx, dy).rg;
  float halo = textureGrad(fSigns, uv, dx * 4.0 + vec2(0.004, 0.0), dy * 4.0 + vec2(0.0, 0.004)).r;
  return vec3(art, halo) * ins.x * ins.y;
}`;

/** The colour chunk's sign branch (kind 8). */
export const FRAG_SIGN = `} else if (fKind == 8) {
  // a sign: a brand's print on its board, in its field's and its ink's colours (vColor, vTint). A lit box (an LED wall, a backlit print)
  // glows whole at night, fuller at its middle; a dark board's letters are light, with a halo on the board. By day they are paint.
  // vLook: its size, its foot, lit box or not (under 0: its case). vAux.z: its brand
  diffuseColor.rgb = vec3(0.022, 0.024, 0.027);
  fRough = 0.45;
  if (vLook.w > -0.5) {
    vec2 sz = vLook.xy, p = vec2(vFuv.x, vFuv.y - vLook.z), pw = fwidth(p);
    vec3 art = fSignArt(p, sz, vAux.z), field = vColor.rgb, ink = vTint, second = mix(field, ink, 0.6);
    float box = vLook.w, edge = min(min(p.x, sz.x - p.x), min(p.y, sz.y - p.y)), fr = 0.012 * min(sz.x, sz.y) + 0.04;
    float rim = smoothstep(fr - max(pw.x, pw.y), fr + max(pw.x, pw.y), edge), even = 0.8 + 0.2 * smoothstep(0.0, 0.35 * min(sz.x, sz.y), edge);
    vec3 face = mix(mix(field, second, art.y), ink, art.x);
    // (a white field is no brighter than a blue one looks: a large lit board over the bloom's threshold drowns its own print)
    vec3 led = face * even * 0.38 / (0.4 + 1.3 * dot(face, vec3(0.3, 0.55, 0.15)));
    vec3 neon = (ink * art.x + second * art.y) * 0.85 + ink * art.z * (1.0 - art.x) * 0.12;
    diffuseColor.rgb = mix(diffuseColor.rgb, face * 0.7, rim);
    fGlow = mix(neon, led, box) * rim * (0.04 * box + fNight);
    fRough = mix(0.5, 0.3, box);
  }
`;
