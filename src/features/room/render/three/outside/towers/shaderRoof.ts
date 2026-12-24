// The facade shader's colour for what lies and stands on a roof (`shaderKinds.ts` puts these among its branches): the roof's own make, a
// solar panel's modules, and a grille drawn on a quad (`grille.ts`); then the roof's lamps at night, on all that is by them.
import { GRID } from '../plan';

/** A roof: its make, its seams and patches, where the rain lies, its drains. */
const ROOF = `} else if (fKind == 1) {
  // a roof, each of its own make, as an old American city's: most are rolled sheets (dark tar, tar under silver paint, a grey membrane) with
  // their patches; some gravel; few a sedum garden inside a gravel margin, or pavers on black. Water marks over them all, a stain round each drain, grime and the sky's shade along the parapet. Vlook: the roof's rect
  vec2 g = vFuv, gw = fwidth(g);
  float px = max(gw.x, gw.y), seed = vAux.x, make = fHash(vec2(seed, 3.3)), rr = fHash(vec2(seed, 6.1));
  float edge = min(min(g.x - vLook.x, vLook.y - g.x), min(g.y - vLook.z, vLook.w - g.y));
  float sheetF = 1.0 - smoothstep(0.25, 0.8, px), grainF = 1.0 - smoothstep(0.1, 0.4, px);
  float big = mix(fNoise(g * 0.09 + seed), 0.5, smoothstep(2.0, 8.0, px)), mid = mix(fNoise(g * 0.41 + seed * 1.7), 0.5, smoothstep(0.5, 2.0, px));
  float grit = mix(fNoise(g * 3.7 + seed) * 0.6 + fNoise(g * 11.0) * 0.4, 0.5, grainF < 0.01 ? 1.0 : 1.0 - grainF);
  float tar = step(make, 0.36);
  vec3 c;
  if (make < 0.78) {
    // rolled sheets two metres wide, each row's ends lapped where the rolls ran out. Tar: near black, now and then a red oxide; its laps are
    // paler smears of mastic. Silver: tar under an aluminium coat, bright, worn through to the tar in patches. Membrane: grey, its welded
    // seams fine dark lines, the dirt the rain leaves along them a soft band
    vec2 s = rr < 0.5 ? g : g.yx;
    float q = s.x / 2.0, l = fract(q), row = floor(q), roll = 7.0 + 5.0 * fHash(vec2(row, seed * 1.3)), e = fract(s.y / roll + fHash(vec2(row, seed + 2.7)));
    float sd = min(min(l, 1.0 - l) * 2.0, min(e, 1.0 - e) * roll);
    float lap = mix(smoothstep(0.035 + px * 0.5, 0.0, sd), 0.03, 1.0 - sheetF), soil = mix(smoothstep(0.5, 0.0, sd), 0.2, 1.0 - sheetF);
    vec3 pitch = mix(vec3(0.042, 0.041, 0.04), vec3(0.082, 0.078, 0.072), rr);
    if (tar > 0.5) {
      c = mix(pitch, vec3(0.17, 0.075, 0.055) * (0.8 + 0.4 * rr), step(fHash(vec2(seed, 9.7)), 0.13)) * (1.0 + 0.55 * lap + 0.12 * soil);
    } else if (make < 0.66) {
      float worn = smoothstep(0.5, 0.78, fNoise(g * 0.31 + seed * 2.3) * 0.6 + mid * 0.4) * 0.75;
      float brush = mix(fNoise(vec2(s.x * 3.0, s.y * 0.2) + seed), 0.5, 1.0 - sheetF);
      c = mix(mix(vec3(0.4, 0.41, 0.42), vec3(0.56, 0.56, 0.55), rr) * (0.9 + 0.2 * brush) * (1.0 - 0.3 * lap - 0.12 * soil), pitch * 1.6, worn);
    } else {
      c = mix(vec3(0.27, 0.285, 0.29), vec3(0.42, 0.42, 0.405), rr) * (1.0 - 0.34 * lap - 0.1 * soil);
    }
    c *= 0.97 + 0.08 * mix(fHash(vec2(row, seed)), 0.5, 1.0 - sheetF);
    // a repair now and then: a square of newer sheet, fresh black or a pale coat (it holds farther off than a seam does)
    vec2 pq = g / vec2(9.0, 7.0) + seed, pc = floor(pq), pf = fract(pq), po = 0.3 + 0.4 * vec2(fHash(pc + 3.1), fHash(pc + 5.9)), ps = 0.08 + 0.14 * vec2(fHash(pc + 7.3), fHash(pc + 9.1));
    float mend = step(0.52, fHash(pc + 1.7)) * fBand(po.x - ps.x, po.x + ps.x, pf.x, gw.x / 9.0) * fBand(po.y - ps.y, po.y + ps.y, pf.y, gw.y / 7.0);
    c = mix(c, fHash(pc + 11.0) < 0.5 ? vec3(0.03) : vec3(0.33, 0.335, 0.34), mend * 0.62 * (1.0 - smoothstep(0.8, 2.6, px)));
    c *= 0.68 + 0.5 * smoothstep(0.25, 0.7, big * 0.6 + mid * 0.4);
  } else if (make < 0.91) {
    // gravel: its stones' grain, thin where the wind has swept it off the dark felt under it
    float bare = smoothstep(0.66, 0.8, fNoise(g * 0.23 + seed * 3.1) * 0.7 + mid * 0.3);
    c = mix(vColor.rgb * (0.66 + 0.6 * big) * (0.74 + 0.52 * grit), vec3(0.11, 0.11, 0.105) * (0.8 + 0.4 * grit), bare * 0.7);
  } else if (make < 0.94) {
    float bloom = smoothstep(0.34, 0.66, mid * 0.6 + big * 0.4);
    c = mix(vec3(0.06, 0.082, 0.035), vec3(0.135, 0.115, 0.05), bloom) * (0.65 + 0.7 * grit);
    c = mix(vColor.rgb * (0.74 + 0.52 * grit), c, smoothstep(0.85, 1.15, edge));
  } else {
    vec2 pv = g / vec2(1.2, 0.8), pf = abs(fract(pv) - 0.5);
    float slab = mix(smoothstep(0.5, 0.44, max(pf.x, pf.y)), 0.8, 1.0 - sheetF);
    c = mix(vec3(0.05), vec3(0.19, 0.185, 0.17) * (0.88 + 0.24 * mix(fHash(floor(pv) + seed), 0.5, 1.0 - sheetF)), slab * step(make, 0.97));
    c *= 0.8 + 0.4 * big;
  }
  // where the rain lies after a storm: a pond a little darker, its ragged tide line darker still; streaks of grime run from it
  float pond = fNoise(g * 0.13 + seed * 2.9) + 0.07 * (fNoise(g * 0.9 + seed) - 0.5) + 0.03 * (fNoise(g * 2.7) - 0.5), pw = fwidth(pond);
  float tide = mix(smoothstep(0.02 + pw, 0.0, abs(pond - 0.63)), 0.0, 1.0 - sheetF), wet = smoothstep(0.61, 0.65, pond);
  float grime = mix(smoothstep(0.55, 0.8, fNoise(vec2(g.x * 1.6, g.y * 0.09) + seed * 4.3)), 0.25, 1.0 - sheetF) * smoothstep(0.45, 0.6, pond);
  c *= (1.0 - 0.14 * wet) * (1.0 - 0.2 * tide) * (1.0 - 0.18 * grime);
  // (on tar the pond's dried silt is paler than the roof: a grey stain)
  c += tar * vec3(0.05, 0.047, 0.042) * (0.6 * wet + tide + 0.5 * grime);
  // a drain each dozen metres, its grate a dark dot, the silt round it a wide soft stain
  vec2 dq = g / 12.0 + seed * 0.37, dc = (fract(dq) - 0.3 - 0.4 * vec2(fHash(floor(dq) + 2.3), fHash(floor(dq) + 8.9))) * 12.0;
  float dr = length(dc);
  c *= 1.0 - mix(0.75 * smoothstep(0.17 + px, 0.17 - px, dr), 0.0, 1.0 - sheetF) - 0.22 * smoothstep(1.7, 0.2, dr) * (0.5 + 0.5 * mid);
  diffuseColor.rgb = c * (0.78 + 0.22 * smoothstep(0.0, 3.0, edge));
  fRough = make >= 0.36 && make < 0.66 ? 0.78 : 0.94;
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
  } else if (vLook.z < 3.5) {
    // a duct's lengths of folded sheet: a flange each 1.2 m (a dark joint, the fold's pale edge beside it), each length a touch off the next
    float s = p.x / 1.2, farS = smoothstep(0.03, 0.12, pw.x), sd = (0.5 - abs(fract(s) - 0.5)) * 1.2;
    float joint = mix(smoothstep(0.03 + pw.x, 0.0, sd), 0.03, farS), fold = mix(fBand(0.04, 0.09, sd, pw.x), 0.06, farS);
    diffuseColor.rgb = body * (0.94 + 0.12 * mix(fHash(vec2(floor(s), sz.x)), 0.5, farS)) * (1.0 - 0.5 * joint + 0.22 * fold);
    fRough = 0.42;
    fMetal = 0.55;
  }`;

/** The grilles that are no machine's: glass over a lit room, a lamp's lens or a beam's bulbs, walkway pads, a deck's boards, open steel work. */
const FITTINGS = ` else if (vLook.z < 4.5) {
    // glass in a frame, a skylight's or a window's: panes (vLook.w across) on dark bars. By day the sky in it; at night the room's light
    // (vColor), each pane a touch its own, brighter toward the middle; some rooms are dark (vAux.x: the room's seed)
    float cw = sz.x / max(vLook.w, 1.0), ch = sz.y / max(1.0, floor(sz.y / cw + 0.5));
    vec2 c = p / vec2(cw, ch), e = (0.5 - abs(fract(c) - 0.5)) * vec2(cw, ch);
    float farG = smoothstep(0.12, 0.4, px / min(cw, ch)), bar = mix(smoothstep(0.04 + px, 0.04 - px, min(min(e.x, e.y), rim * 0.6)), 0.14, farG);
    float on = step(0.3, fHash(vec2(vAux.x, 4.7))) * (0.6 + 0.4 * mix(fHash(floor(c) + vAux.x), 0.5, farG));
    diffuseColor.rgb = mix(vec3(0.02, 0.028, 0.036) + fHor * 0.05, vec3(0.06, 0.063, 0.066), bar);
    fRough = mix(0.1, 0.6, bar);
    fGlow = vColor.rgb * on * (1.0 - bar) * (0.45 + 0.55 * smoothstep(0.0, 0.45, rim / min(sz.x, sz.y) * 2.0)) * fNight;
  } else if (vLook.z < 5.5) {
    // a lamp's lens, or (vLook.w over 1) a row of bulbs along a beam's dark face: frosted white by day, lit at night; far off, their mean
    float cw = sz.x / max(vLook.w, 1.0), R = min(cw, sz.y) * 0.5;
    float spot = smoothstep(R + px, R - px, length(vec2((fract(p.x / cw) - 0.5) * cw, p.y - sz.y * 0.5)));
    float bulb = vLook.w > 1.5 ? mix(spot,0.785 * min(cw, sz.y) / max(cw, sz.y), smoothstep(0.3, 1.0, px / R)) : 1.0;
    diffuseColor.rgb = mix(vec3(0.05, 0.045, 0.04), vec3(0.78, 0.77, 0.74), bulb);
    fRough = 0.4;
    fGlow = vColor.rgb * bulb * 2.2 * fNight;
  } else if (vLook.z < 6.5) {
    // walkway pads: rubber tiles 60 cm square, a dark joint round each, each a touch off the next, paler where feet wore its middle
    vec2 t = p / 0.6, tw = pw / 0.6, tf = abs(fract(t) - 0.5);
    float farT = smoothstep(0.2, 0.6, max(tw.x, tw.y));
    float joint = mix(max(smoothstep(0.46 - tw.x, 0.46 + tw.x, tf.x), smoothstep(0.46 - tw.y, 0.46 + tw.y, tf.y)), 0.15, farT);
    diffuseColor.rgb = vColor.rgb * (0.88 + 0.24 * mix(fHash(floor(t) + sz), 0.5, farT)) * (1.0 - 0.6 * joint) * (1.0 + 0.12 * (1.0 - farT) * smoothstep(0.4, 0.1, max(tf.x, tf.y)));
    fRough = 0.95;
  } else if (vLook.z < 7.5) {
    // a deck's boards 14 cm wide along the quad, their ends staggered, each its own tone, a dark gap between two
    float by = p.y / 0.14, bw = pw.y / 0.14, row = floor(by), farB = smoothstep(0.2, 0.6, bw);
    float gap = mix(smoothstep(0.42 - bw, 0.42 + bw, abs(fract(by) - 0.5)), 0.16, farB);
    float ex = fract(p.x / 2.4 + fHash(vec2(row, sz.x))), end = mix(smoothstep(0.012 + pw.x, 0.0, min(ex, 1.0 - ex) * 2.4), 0.0, farB);
    diffuseColor.rgb = body * (0.82 + 0.36 * mix(fHash(vec2(row, sz.y)), 0.5, farB)) * (1.0 - 0.6 * gap) * (1.0 - 0.5 * end);
    fRough = 0.85;
  } else {
    // open steel work, the rest cut away: a ladder's stiles and rungs (vLook.w 0), or a frame's cross braces between its legs (1). A bar
    // holds a pixel's width far off
    float t = max(0.022, 0.6 * px), a;
    if (vLook.w < 0.5) {
      a = min(abs(min(p.x, sz.x - p.x) - t), abs(fract(p.y / 0.3) - 0.5) * 0.3);
    } else {
      vec2 q = p / sz;
      a = min(min(abs(q.x - q.y), abs(q.x + q.y - 1.0)) * sz.x * sz.y / length(sz), abs(min(p.y, sz.y - p.y) - t));
    }
    if (a > t) discard;
    diffuseColor.rgb = vColor.rgb;
    fRough = 0.5;
    fMetal = 0.5;
  }`;

/** The roof's branches of the colour chunk's `if`, each from its own `} else if`. */
export const FRAG_ROOF = `${ROOF}\n${SOLAR}\n${GRILLE}${FITTINGS}`;

const AV = (GRID.avenue / 2).toFixed(1),
  ST = (GRID.street / 2).toFixed(1);

/**
 * After the `if`: a roof's lamps at night light the roof, its parapet and what stands by them (a wall keeps its floodlights in these places);
 * a dark roof shows a pool too (tar has a sheen). And the street's own light comes up over a roof's edge: a warm rim on the parapet (a plain
 * vertex whose vAux.z is 0.5) and on the roof by it, fainter the higher the roof.
 */
export const FRAG_ROOF_LAMPS = `
if (fNight > 0.0 && (fKind == 1 || fKind == 2 || fKind == 7 || fKind == 10)) {
  vec3 fTake = diffuseColor.rgb * 0.6 + 0.045;
  if (vWashY.x + vWashY.y > 0.5) fGlow += fTake * (fLamp(vWash, vWashY.x) + fLamp(vTint, vWashY.y)) * fNight;
  if (fKind == 1 || (fKind == 2 && abs(vAux.z - 0.5) < 0.1)) {
    float fAx = vFW.x - ${GRID.av0.toFixed(1)}, fDx = abs(fAx - floor(fAx / ${GRID.px.toFixed(1)} + 0.5) * ${GRID.px.toFixed(1)}) - ${AV};
    float fSz = -vFW.z - ${ST}, fDz = abs(fSz - floor(fSz / ${GRID.pz.toFixed(1)} + 0.5) * ${GRID.pz.toFixed(1)}) - ${ST};
    float fSpill = (exp(-max(fDx, 0.0) / 2.5) + exp(-max(fDz, 0.0) / 2.5)) * exp(-vFW.y / 45.0);
    fGlow += fTake * vec3(1.0, 0.56, 0.24) * fSpill * (fKind == 1 ? 0.35 : 0.25 + 0.4 * max(vFN.y, 0.0)) * fNight;
  }
}`;
