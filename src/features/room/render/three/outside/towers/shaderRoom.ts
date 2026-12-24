// The facade shader's rooms behind the panes (`shaderWall.ts` calls them near the eye, interior mapping): the eye's ray goes on into a box
// the room's size and meets its back wall, a side wall, the floor or the ceiling, and what stands in it. `shaderLib.ts` puts them after its
// helpers (they use its hash and noise).

/** The rooms' helpers: an office's surfaces, a home, and the room a pane's ray sees. */
export const FRAG_ROOM = `
/**
 * An office where the ray ends at q. up: the ray's way up; surf: x 1 on the floor or the ceiling, y 1 on the back wall; soft: a pixel's width
 * across and along the depth. Its albedo and its light: a ceiling of light panels, pale desks in rows on a dark carpet, walls brighter
 * toward the ceiling, the desks' screens and chair backs dark against the back wall.
 */
vec2 fOffice(vec3 q, float up, vec2 surf, float hr, vec2 soft) {
  if (surf.x > 0.5 && up > 0.0) {
    float pnl = smoothstep(0.3 + soft.x, 0.3 - soft.x, abs(fract(q.x / 2.4) - 0.5) * 2.4) * smoothstep(0.6 + soft.y, 0.6 - soft.y, abs(fract(q.z / 2.4 + 0.25) - 0.5) * 2.4);
    return vec2(0.7, 0.14 + 3.6 * pnl);
  }
  if (surf.x > 0.5) {
    vec2 d = abs(fract(vec2(q.x / 3.2 + hr, q.z / 2.6)) - 0.5) * vec2(3.2, 2.6);
    float desk = smoothstep(0.95 + soft.x, 0.95 - soft.x, d.x) * smoothstep(0.42 + soft.y, 0.42 - soft.y, d.y);
    return vec2(mix(0.14, 0.5, desk), 0.3 + 0.5 * exp(-q.z / 6.0));
  }
  float top = 0.95 + 0.4 * step(0.55, fHash(vec2(floor(q.x / 0.7), hr)));
  return vec2(mix(0.6, 0.1, surf.y * smoothstep(top + soft.x, top - soft.x, q.y)), 0.2 + 0.55 * smoothstep(0.0, 3.0, q.y));
}
/**
 * A home's room from p along rd, in a box (wide, high, deep). who: the room's own number, 1 where its TV is on. Its light toward the eye and
 * its albedo by day: a lamp (a shade hanging in the middle, or a standing lamp by the back wall) whose light falls off fast, so the corners
 * stay dark; a sofa along the back wall, a shelf of books at one end, a picture or the TV's screen; a TV's blue light flickers on it all.
 */
vec4 fHome(vec3 p, vec3 rd, vec3 box, vec2 who, vec3 lamp) {
  vec3 tt = (vec3(rd.x > 0.0 ? box.x : 0.0, rd.y > 0.0 ? box.y : 0.0, box.z) - p) / rd;
  float t = min(min(tt.x, tt.y), tt.z), hr = who.x, tv = who.y, side = step(0.5, fract(hr * 3.1)), alb;
  bool level = tt.y <= min(tt.x, tt.z), back = !level && tt.z <= tt.x;
  vec3 q = p + rd * t, tp = vec3(box.x * 0.5, 1.5, box.z);
  vec3 lp = fract(hr * 5.7) < 0.5 ? vec3(box.x * (0.3 + 0.4 * hr), box.y - 0.55, box.z * 0.55) : vec3(box.x * (0.14 + 0.72 * side), 1.4, box.z - 0.6);
  float tf = rd.y < 0.0 ? (0.48 - p.y) / rd.y : 1e9;
  vec3 qd = p + rd * tf;
  if (tf < t && qd.z > box.z - 0.95 && abs(qd.x - box.x * 0.5) < box.x * 0.28) { q = qd; alb = 0.13; back = false; }
  else if (level) alb = rd.y > 0.0 ? 0.7 : 0.3;
  else alb = 0.5 + 0.25 * hr;
  vec2 pc = abs(q.xy - tp.xy);
  bool screen = back && pc.x < 0.6 && pc.y < 0.34;
  if (back && abs(q.x - box.x * (0.86 - 0.72 * side)) < 0.5 && q.y < 1.9) alb = 0.1 + 0.3 * fHash(vec2(floor(q.y / 0.38) + hr, floor(q.x / 0.14)));
  if (screen) alb *= 0.35;
  vec3 tvC = vec3(0.4, 0.58, 1.0) * tv * (0.5 + 0.5 * fNoise(vec2(fTime * 2.3, hr * 91.0)));
  float dl = dot(q - lp, q - lp), dt = dot(q - tp, q - tp), on = 1.0 - 0.8 * tv;
  vec3 col = alb * (lamp * (0.05 + on * 1.3 / (1.0 + dl * 0.55)) + tvC / (1.0 + dt * 0.3));
  if (screen) col = mix(col, tvC * 1.4, tv);
  vec3 oc = p - lp;
  float b = dot(oc, rd), c = dot(oc, oc) - 0.05;
  if (b < 0.0 && b * b > c) { col = lamp * 3.4 * on; alb = 1.0; }
  return vec4(col, alb * (0.15 + 0.85 * exp(-q.z / 2.5)));
}
/**
 * The room a pane's ray sees from p (across, up, 0) along rd (across, up, in), in a box (wide, high, deep). who: 1 for a home, the room's own
 * number, 1 where its TV is on; lamp: its lamps' colour; soft: a pixel's width. Its light toward the eye (rgb) and its albedo by day (a).
 */
vec4 fRoomIn(vec3 p, vec3 rd, vec3 box, vec3 who, vec3 lamp, vec2 soft) {
  if (who.x > 0.5) return fHome(p, rd, box, who.yz, lamp);
  vec3 tt = (vec3(rd.x > 0.0 ? box.x : 0.0, rd.y > 0.0 ? box.y : 0.0, box.z) - p) / rd;
  vec3 q = p + rd * min(min(tt.x, tt.y), tt.z);
  float level = step(tt.y, min(tt.x, tt.z));
  vec2 al = fOffice(q, rd.y, vec2(level, (1.0 - level) * step(tt.z, tt.x)), who.y, soft);
  return vec4(lamp * al.x * al.y, al.x * (0.15 + 0.85 * exp(-q.z / 2.5)));
}`;
