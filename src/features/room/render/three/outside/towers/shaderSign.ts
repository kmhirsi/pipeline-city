// The facade shader's sign (`shaderKinds.ts` puts it in, `facade.ts` its helper; Low's twin `../lowglslbody.ts` calls the same): a board's
// print from the signs' picture (`signatlas.ts`), a brand's mark and word on its field. A board is one of four makes (`signboard.ts`):
// letters of light on a dark board, a backlit box, an LED wall, a tube of neon round the letters. By day they are paint.

/** The fragment shader's sign helpers, after the facade's own (`shaderLib.ts`): they need `fTime` declared. */
export const FRAG_SIGN_LIB = `
uniform sampler2D fSigns;
float sgH(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float sgN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sgH(i), sgH(i + vec2(1.0, 0.0)), f.x), mix(sgH(i + vec2(0.0, 1.0)), sgH(i + vec2(1.0, 1.0)), f.x), f.y);
}
float sgL(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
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
}
/**
 * A backlit box's light: its print on sheets over tubes. The light is not even: fuller at the middle, a little from the top, a faint
 * stripe a tube, a seam a sheet, each sheet its own age, slow blots. A large box is dimmer, and a white field is no brighter than a blue
 * one looks: a large lit board over the bloom's threshold drowns its own print.
 */
vec3 fSignBox(vec2 p, vec2 sz, vec3 face, float aa) {
  float mn = min(sz.x, sz.y), edge = min(min(p.x, sz.x - p.x), min(p.y, sz.y - p.y)), near = 1.0 - smoothstep(0.1, 0.4, aa);
  float pan = clamp(sz.y * 0.5, 1.0, 3.0), sd = sgH(sz), seam = abs(fract(p.x / pan + 0.5) - 0.5) * pan;
  float even = (0.6 + 0.4 * smoothstep(0.0, 0.42 * mn, edge)) * (0.84 + 0.16 * p.y / sz.y);
  float blot = 0.8 + 0.3 * sgN(p * (1.9 / mn) + sd * 13.0), sheet = 0.9 + 0.1 * sgH(vec2(floor(p.x / pan + 0.5), sd));
  float fine = (1.0 + 0.06 * cos(p.x * 9.0) * near) * (1.0 - 0.3 * smoothstep(0.03 + aa, 0.03, seam) * near);
  float big = mix(1.0, 0.6, smoothstep(30.0, 220.0, sz.x * sz.y));
  return mix(face, vec3(sgL(face)), 0.14) * even * blot * sheet * fine * big * 0.38 / (0.4 + 1.3 * sgL(face));
}
/**
 * An LED wall's picture: its brand's lighter paint as the print on its darker one, a slow drift of light behind it; a long one is a ticker,
 * its print runs along it. Near, its lamps show as a grid and its cabinets differ a little. Dim: a screen is a large thing.
 */
vec3 fSignLed(vec2 p, vec2 sz, vec3 art, vec3 field, vec3 ink, float aa) {
  float mn = min(sz.x, sz.y), cell = 0.28, fl = step(sgL(ink), sgL(field)), sd = sgH(sz), t = fTime * 0.11 + sd * 7.0;
  vec3 hi = mix(ink, field, fl), lo = mix(field, ink, fl);
  vec2 g = p / cell, gd = abs(fract(g) - 0.5), pc = (floor(g) + 0.5) * cell;
  float lamp = mix(smoothstep(0.47, 0.3, max(gd.x, gd.y)), 0.6, smoothstep(0.2, 0.55, aa / cell));
  float drift = smoothstep(0.25, 0.8, sgN(vec2(pc.x * 2.4 / mn + t, pc.y * 2.4 / mn - t * 0.6)));
  float bars = smoothstep(0.3, 0.5, abs(fract((pc.x + pc.y * 0.6) / (mn * 0.55) - t * 0.8) - 0.5));
  float cab = 0.88 + 0.12 * sgH(floor(p / (cell * 8.0)) + sd);
  vec3 back = lo * (0.45 + 0.9 * drift) + hi * (0.04 + 0.2 * drift * bars);
  vec3 pic = mix(mix(back, mix(lo, hi, 0.6), art.y), hi, art.x);
  return pic * lamp * cab * mix(1.0, 0.75, smoothstep(60.0, 500.0, sz.x * sz.y)) * 0.54 / (0.42 + 1.2 * sgL(pic));
}
/**
 * A sign's face at p on its board of size sz (m): its paint (returned) and its light (glow). id: its make (0 letters of light, 1 a backlit
 * box, 2 an LED wall, 3 a neon tube round its letters), its brand. field, ink: its two paints. A dark frame runs round every board.
 */
vec3 fSignFace(vec2 p, vec2 sz, vec2 id, vec3 field, vec3 ink, float night, out vec3 glow) {
  vec2 pw = fwidth(p), mid = sz * 0.5;
  float mn = min(sz.x, sz.y), aa = max(pw.x, pw.y), box = step(0.5, id.x) * step(id.x, 1.5), led = step(1.5, id.x) * step(id.x, 2.5), line = step(2.5, id.x);
  float edge = min(min(p.x, sz.x - p.x), min(p.y, sz.y - p.y)), fr = clamp(0.03 * mn, 0.07, 0.45), rim = smoothstep(fr - aa, fr + aa, edge);
  // (a ticker's print runs along it; a tube's letters are smaller, inside the tube)
  vec2 pa = mix(p + vec2(led * step(2.8, sz.x / sz.y) * fTime * 0.9, 0.0), (p - mid) * 1.34 + mid, line);
  vec3 art = fSignArt(pa, sz, id.y), second = mix(field, ink, 0.6), dark = vec3(0.022, 0.024, 0.027);
  vec3 face = mix(mix(mix(field, dark, line), second, art.y), ink, art.x);
  // the tube: a round-cornered line inside the frame; far off it is thinner than a pixel, and its light is its share of it
  float off = fr + 0.07 * mn + 0.04, rr = 0.14 * mn, tw = clamp(0.02 * mn, 0.03, 0.09);
  vec2 dd = abs(p - mid) - (mid - off - rr);
  float dl = abs(length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - rr);
  float tube = smoothstep(tw + aa, tw - aa, dl) * min(1.0, 1.5 * tw / aa) * line;
  vec3 neon = (ink * art.x + second * art.y) * 0.85 + ink * art.z * (1.0 - art.x) * 0.12;
  neon += field * line * (tube * 0.9 + exp(-dl * dl / (tw * tw * 60.0)) * 0.16 * (1.0 - tube));
  vec3 lit = mix(mix(neon, fSignBox(p, sz, face, aa), box), fSignLed(pa, sz, art, field, ink, aa), led);
  glow = lit * rim * (0.04 * (box + led) + night);
  // by day: paint, a quiet one on a box; a dark screen; a tube is pale glass
  vec3 paint = mix(mix(face * 0.7, mix(face, vec3(sgL(face)), 0.25) * 0.52, box), vec3(0.03, 0.032, 0.036) + face * 0.05, led);
  return mix(vec3(0.03, 0.032, 0.035), mix(paint, field * 0.45 + 0.08, tube), rim);
}`;

/** The colour chunk's sign branch (kind 8). */
export const FRAG_SIGN = `} else if (fKind == 8) {
  // a sign: a brand's print on its board, in its field's and its ink's colours (vColor, vTint). vLook: its size, its foot, its make (under
  // 0: its case). vAux.z: its brand
  diffuseColor.rgb = vec3(0.022, 0.024, 0.027);
  fRough = 0.45;
  if (vLook.w > -0.5) {
    vec3 sg;
    diffuseColor.rgb = fSignFace(vec2(vFuv.x, vFuv.y - vLook.z), vLook.xy, vec2(vLook.w, vAux.z), vColor.rgb, vTint, fNight, sg);
    fGlow = sg;
#ifdef F_HIGH
    // (High: the signs near the window are the night's bright things, well into the bloom's knee; the far ones stay under the towers' crowns)
    fGlow *= 1.5 + 1.1 * (1.0 - smoothstep(350.0, 1500.0, length(vFW - cameraPosition)));
#endif
    fRough = vLook.w > 0.5 && vLook.w < 2.5 ? 0.3 : 0.5;
  }
`;
