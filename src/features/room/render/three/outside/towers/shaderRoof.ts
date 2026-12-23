// The facade shader's colour for what lies and stands on a roof (`shaderKinds.ts` puts these among its branches): the roof's own make, a
// solar panel's modules, and a grille drawn on a quad (`grille.ts`); then the roof's lamps at night, on all that is by them.

/** A roof: its make, its seams and patches, where the rain lies, its drains. */
const ROOF = `} else if (fKind == 1) {
  // a roof, each of its own make: a pale membrane in welded sheets with a patch here and there, gravel, a sedum garden inside a gravel margin,
  // or dark bitumen with its pavers. Water marks over them all, a stain round each drain, grime and the sky's shade along the parapet. Vlook: the roof's rect
  vec2 g = vFuv, gw = fwidth(g);
  float px = max(gw.x, gw.y), seed = vAux.x, make = fHash(vec2(seed, 3.3)), rr = fHash(vec2(seed, 6.1));
  float edge = min(min(g.x - vLook.x, vLook.y - g.x), min(g.y - vLook.z, vLook.w - g.y));
  float sheetF = 1.0 - smoothstep(0.25, 0.8, px), grainF = 1.0 - smoothstep(0.1, 0.4, px);
  float big = mix(fNoise(g * 0.09 + seed), 0.5, smoothstep(2.0, 8.0, px)), mid = mix(fNoise(g * 0.41 + seed * 1.7), 0.5, smoothstep(0.5, 2.0, px));
  float grit = mix(fNoise(g * 3.7 + seed) * 0.6 + fNoise(g * 11.0) * 0.4, 0.5, grainF < 0.01 ? 1.0 : 1.0 - grainF);
  vec3 c;
  if (make < 0.42) {
    // sheets two metres wide, each row's ends lapped where the rolls ran out: a welded seam is a fine dark line, the dirt the rain leaves along
    // it a soft band. A repair now and then: a square of newer membrane, paler or darker than the sheets under it
    vec2 s = rr < 0.5 ? g : g.yx;
    float q = s.x / 2.0, l = fract(q), row = floor(q), roll = 7.0 + 5.0 * fHash(vec2(row, seed * 1.3)), e = fract(s.y / roll + fHash(vec2(row, seed + 2.7)));
    float sd = min(min(l, 1.0 - l) * 2.0, min(e, 1.0 - e) * roll);
    float lap = mix(smoothstep(0.035 + px * 0.5, 0.0, sd), 0.03, 1.0 - sheetF), soil = mix(smoothstep(0.5, 0.0, sd), 0.2, 1.0 - sheetF);
    c = mix(vec3(0.27, 0.285, 0.29), vec3(0.42, 0.42, 0.405), rr) * (0.97 + 0.08 * mix(fHash(vec2(row, seed)), 0.5, 1.0 - sheetF)) * (1.0 - 0.34 * lap - 0.1 * soil);
    vec2 pq = g / vec2(9.0, 7.0) + seed, pc = floor(pq), pf = fract(pq), po = 0.3 + 0.4 * vec2(fHash(pc + 3.1), fHash(pc + 5.9)), ps = 0.08 + 0.14 * vec2(fHash(pc + 7.3), fHash(pc + 9.1));
    float mend = step(0.7, fHash(pc + 1.7)) * fBand(po.x - ps.x, po.x + ps.x, pf.x, gw.x / 9.0) * fBand(po.y - ps.y, po.y + ps.y, pf.y, gw.y / 7.0);
    c *= 1.0 + mend * (fHash(pc + 11.0) - 0.4) * 0.34 * sheetF;
    c *= 0.68 + 0.5 * smoothstep(0.25, 0.7, big * 0.6 + mid * 0.4);
  } else if (make < 0.74) {
    // gravel: its stones' grain, thin where the wind has swept it off the dark felt under it
    float bare = smoothstep(0.66, 0.8, fNoise(g * 0.23 + seed * 3.1) * 0.7 + mid * 0.3);
    c = mix(vColor.rgb * (0.66 + 0.6 * big) * (0.74 + 0.52 * grit), vec3(0.11, 0.11, 0.105) * (0.8 + 0.4 * grit), bare * 0.7);
  } else if (make < 0.9) {
    float bloom = smoothstep(0.34, 0.66, mid * 0.6 + big * 0.4);
    c = mix(vec3(0.06, 0.082, 0.035), vec3(0.135, 0.115, 0.05), bloom) * (0.65 + 0.7 * grit);
    c = mix(vColor.rgb * (0.74 + 0.52 * grit), c, smoothstep(0.85, 1.15, edge));
  } else {
    vec2 pv = g / vec2(1.2, 0.8), pf = abs(fract(pv) - 0.5);
    float slab = mix(smoothstep(0.5, 0.44, max(pf.x, pf.y)), 0.8, 1.0 - sheetF);
    c = mix(vec3(0.05), vec3(0.19, 0.185, 0.17) * (0.88 + 0.24 * mix(fHash(floor(pv) + seed), 0.5, 1.0 - sheetF)), slab * step(make, 0.95));
    c *= 0.8 + 0.4 * big;
  }
  // where the rain lies after a storm: a pond a little darker, its ragged tide line darker still; streaks of grime run from it
  float pond = fNoise(g * 0.13 + seed * 2.9) + 0.07 * (fNoise(g * 0.9 + seed) - 0.5) + 0.03 * (fNoise(g * 2.7) - 0.5), pw = fwidth(pond);
  float tide = mix(smoothstep(0.02 + pw, 0.0, abs(pond - 0.63)), 0.0, 1.0 - sheetF), wet = smoothstep(0.61, 0.65, pond);
  float grime = mix(smoothstep(0.55, 0.8, fNoise(vec2(g.x * 1.6, g.y * 0.09) + seed * 4.3)), 0.25, 1.0 - sheetF) * smoothstep(0.45, 0.6, pond);
  c *= (1.0 - 0.14 * wet) * (1.0 - 0.2 * tide) * (1.0 - 0.18 * grime);
  // a drain each dozen metres, its grate a dark dot, the silt round it a wide soft stain
  vec2 dq = g / 12.0 + seed * 0.37, dc = (fract(dq) - 0.3 - 0.4 * vec2(fHash(floor(dq) + 2.3), fHash(floor(dq) + 8.9))) * 12.0;
  float dr = length(dc);
  c *= 1.0 - mix(0.75 * smoothstep(0.17 + px, 0.17 - px, dr), 0.0, 1.0 - sheetF) - 0.22 * smoothstep(1.7, 0.2, dr) * (0.5 + 0.5 * mid);
  diffuseColor.rgb = c * (0.78 + 0.22 * smoothstep(0.0, 3.0, edge));
  fRough = 0.94;
  fAo = 0.45 + 0.55 * smoothstep(0.0, 1.5, edge);`;

/** A solar panel's row: its modules in their frames. */
const SOLAR = `} else if (fKind == 7) {
  // a row of solar panels: modules side by side in pale aluminium frames, each of dark blue cells between fine silver lines, one module a
  // touch bluer than the next, smooth enough to mirror the sky. vFuv: metres along the row and up its slope. vLook: a module's width, the row's depth
  vec2 q = vFuv / vLook.xy, qw = fwidth(q), g = q * vec2(6.0, 10.0), gw = fwidth(g), d = abs(fract(g) - 0.5), fe = (0.5 - abs(fract(q) - 0.5)) * vLook.xy;
  float far = smoothstep(0.2, 0.6, max(gw.x, gw.y)), farM = smoothstep(0.25, 0.7, max(qw.x, qw.y));
  float cells = mix(max(smoothstep(0.45 - gw.x, 0.45 + gw.x, d.x), smoothstep(0.45 - gw.y, 0.45 + gw.y, d.y)), 0.18, far);
  float pxm = max(qw.x * vLook.x, qw.y * vLook.y), frame = mix(smoothstep(0.035 + pxm, 0.035 - pxm, min(fe.x, fe.y)), 0.14, farM);
  float l = max(cells * 0.45, frame * 1.5);
  diffuseColor.rgb = mix(vec3(0.012, 0.022, 0.06), vec3(0.3, 0.32, 0.34), l * 0.6);
  diffuseColor.rgb *= 1.0 + (mix(fHash(floor(q) + vAux.x), 0.5, farM) - 0.5) * 0.5 * (1.0 - frame);
  fRough = 0.16 + 0.3 * min(l, 1.0);
  fMetal = 0.3 * (1.0 - min(l, 1.0));
  fAo = 1.0;`;

/** A grille on a quad: louvres, fans, a tank's staves, a duct's lengths. */
const GRILLE = `} else if (fKind == 10) {
  // a grille drawn on a quad, in its casing's paint (vColor). vFuv: metres from the quad's corner. vLook: its size, which it is, how many
  vec2 sz = vLook.xy, p = vFuv, pw = fwidth(p);
  float px = max(pw.x, pw.y), rim = min(min(p.x, sz.x - p.x), min(p.y, sz.y - p.y));
  vec3 body = vColor.rgb * (0.9 + 0.2 * fNoise(p * 1.3 + sz));
  fRough = 0.6;
  fAo = max(fAo, 0.72);
  if (vLook.z < 0.5) {
    // louvres in a frame: blades 8 cm apart, each a pale lip over the dark gap under it; far off, their mean
    float f = fract(p.y / 0.08), blade = mix(smoothstep(0.05, 0.6, f) * smoothstep(1.0, 0.85, f), 0.42, smoothstep(0.25, 0.7, pw.y / 0.08));
    diffuseColor.rgb = mix(body, body * mix(0.1, 0.8, blade), smoothstep(0.05 - px, 0.05 + px, rim));
    fMetal = 0.3;
  } else if (vLook.z < 1.5) {
    // fans side by side, each in a round throat: its swept blades in the dark, the hub, a guard of wire rings over them, a pale lip round it
    float cw = sz.x / max(vLook.w, 1.0), R = min(cw, sz.y) * 0.43, id = floor(p.x / cw);
    vec2 d = vec2((fract(p.x / cw) - 0.5) * cw, p.y - sz.y * 0.5);
    float r = length(d), far = smoothstep(0.06, 0.22, px / R), disc = smoothstep(R + px, R - px, r), hub = smoothstep(R * 0.26 + px, R * 0.26 - px, r);
    float blades = mix(smoothstep(-0.25, 0.45, sin((atan(d.y, d.x) + r / R * 1.5) * 5.0 + fHash(vec2(id, sz.x)) * 6.28)), 0.5, far);
    float wire = mix(smoothstep(0.2 + px / (R * 0.16), 0.08, abs(fract(r / (R * 0.16)) - 0.5)), 0.28, far);
    vec3 pit = mix(vec3(0.014), vec3(0.085, 0.09, 0.095), blades * (1.0 - hub));
    pit = mix(pit, vec3(0.21, 0.22, 0.23), max(wire * 0.5, hub * 0.55));
    diffuseColor.rgb = mix(mix(body, body * 1.22, fBand(R, R * 1.13, r, px)), pit, disc);
    fMetal = 0.3 * disc;
  } else if (vLook.z < 2.5) {
    // a tank's staves, each board its own tone, damp and darker toward its foot, in steel hoops, closer set lower down where the water presses
    float sx = p.x / 0.15, farS = smoothstep(0.2, 0.6, pw.x / 0.15), se = min(fract(sx), 1.0 - fract(sx)) * 0.15;
    float gap = mix(smoothstep(0.012 + pw.x, 0.0, se), 0.1, farS), hy = p.y / sz.y, hv = fract(pow(hy, 0.8) * floor(sz.y / 0.5 + 0.5) + 0.35);
    float hoop = mix(fBand(0.0, 0.11, hv, fwidth(hy) * 5.0), 0.11, smoothstep(0.05, 0.2, pw.y));
    body = vColor.rgb * (0.78 + 0.44 * mix(fHash(vec2(floor(sx), sz.x)), 0.5, farS)) * (0.86 + 0.14 * fNoise(vec2(sx * 0.6, p.y * 0.5)));
    diffuseColor.rgb = mix(body * (1.0 - 0.55 * gap) * (0.72 + 0.28 * smoothstep(0.0, 1.3, p.y)), vec3(0.075, 0.08, 0.085), hoop);
    fRough = mix(0.9, 0.5, hoop);
    fMetal = 0.6 * hoop;
  } else {
    // a duct's lengths of folded sheet: a flange each 1.2 m (a dark joint, the fold's pale edge beside it), each length a touch off the next
    float s = p.x / 1.2, farS = smoothstep(0.03, 0.12, pw.x), sd = (0.5 - abs(fract(s) - 0.5)) * 1.2;
    float joint = mix(smoothstep(0.03 + pw.x, 0.0, sd), 0.03, farS), fold = mix(fBand(0.04, 0.09, sd, pw.x), 0.06, farS);
    diffuseColor.rgb = body * (0.94 + 0.12 * mix(fHash(vec2(floor(s), sz.x)), 0.5, farS)) * (1.0 - 0.5 * joint + 0.22 * fold);
    fRough = 0.42;
    fMetal = 0.55;
  }`;

/** The roof's branches of the colour chunk's `if`, each from its own `} else if`. */
export const FRAG_ROOF = `${ROOF}\n${SOLAR}\n${GRILLE}`;

/** After the `if`: a roof's lamps at night light the roof, its parapet and what stands by them (a wall keeps its floodlights in these places). */
export const FRAG_ROOF_LAMPS = `
if (fNight > 0.0 && (fKind == 1 || fKind == 2 || fKind == 7 || fKind == 10) && vWashY.x + vWashY.y > 0.5) {
  fGlow += diffuseColor.rgb * (fLamp(vWash, vWashY.x) + fLamp(vTint, vWashY.y)) * fNight;
}`;
