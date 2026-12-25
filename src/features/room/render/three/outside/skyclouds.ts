// The clouds in the sky's shader (`sky.ts`): the heaps read from their map (`cloudmap.ts`, marched through their volume) and coloured by
// the hour, under thin high streaks of ice. The map is laid out by direction (`CLOUD_LAYOUT`): side to side round the way the window
// looks, and up from the horizon, finer low down where the far heaps are small.
import { VIEW_TURN } from './planview';

/** The map's layout: the angle it spans side to side (radians, the half sky the window can see and a margin for the wind), how fast its rows thin out with height. */
const CLOUD_SPAN = 3.4,
  CLOUD_UP = 2.2;
/** The share of a row's place the top of the sky takes (`1 - exp(-CLOUD_UP * pi / 2)`). */
const CLOUD_TOP = 1 - Math.exp((-CLOUD_UP * Math.PI) / 2);

/** GLSL constants of the layout, for the map's pass and for its reader. */
export const CLOUD_LAYOUT = /* glsl */ `
const float CLOUD_AZ = ${VIEW_TURN.toFixed(5)}, CLOUD_SPAN = ${CLOUD_SPAN.toFixed(5)}, CLOUD_UP = ${CLOUD_UP.toFixed(5)}, CLOUD_TOP = ${CLOUD_TOP.toFixed(6)};
`;

/** The reader: the map's texel for a direction, and the thin high streaks. `cloudTurn`: how far the wind has turned the heaps since the map was drawn. */
export const FRAG_HEAP = /* glsl */ `${CLOUD_LAYOUT}
uniform sampler2D tCloud;
uniform float cloudTurn;
// the moon's light on a heap's top at night (linear), and the pale air low in the night sky behind the town
const vec3 MOON_CLOUD = vec3(0.042, 0.056, 0.092), NIGHT_BAND = vec3(0.024, 0.034, 0.056);
// the heaps toward d: the sun's light in them, the sky's, the air in front of them (each times their cover), and their cover
vec4 cloudAt(vec3 d) {
  float az = mod(atan(d.x, -d.z) - CLOUD_AZ - cloudTurn + 3.14159265, 6.2831853) - 3.14159265;
  float u = az / CLOUD_SPAN + 0.5, v = (1.0 - exp(-asin(clamp(d.y, 0.0, 1.0)) * CLOUD_UP)) / CLOUD_TOP;
  // (four taps round the place: the march's grain, a texel wide, goes into a soft edge)
  vec2 at = vec2(u, v), px = 0.75 / vec2(textureSize(tCloud, 0));
  vec4 heap = texture2D(tCloud, at + px) + texture2D(tCloud, at - px) + texture2D(tCloud, at + vec2(px.x, -px.y)) + texture2D(tCloud, at - vec2(px.x, -px.y));
  return heap * 0.25 * smoothstep(0.5, 0.485, abs(u - 0.5));
}
// thin high streaks of ice, far over the heaps: fine lines drawn out along the wind
float cirrus(vec3 d) {
  vec2 p = d.xz / max(d.y + 0.16, 0.05) * 0.8 + vec2(time * 0.0016, 0.0);
  return smoothstep(0.46, 0.9, fbm(vec2(p.x * 0.5 + 0.9 * fbm(p * 0.6), p.y * 2.2))) * 0.22 * clouds;
}
`;

/** The clouds' colours, which also veil the sun's disc. */
export const FRAG_CLOUDS = /* glsl */ `  // clouds: heaped cumulus over the land (\`cloudAt\`), wide with a grey base overhead, small and close-set toward the horizon, where the air
  // takes them; they drift with the wind. Far over them thin streaks of ice (\`cirrus\`). A heap is white in the sun on its top and its flank
  // toward it, a blue grey at its base and on its far side
  float veil = 0.0, cm = max(dot(d, moonDir), 0.0);
  if (e > 0.0) {
    // the high streaks first: the heaps stand in front of them
    float ice = cirrus(d) * smoothstep(0.01, 0.1, e);
    vec3 iceCol = sunCol * mix(vec3(1.5), vec3(2.2, 1.35, 1.1), lowSun) * up + hor * 0.5 + top * 0.3;
    iceCol = mix(iceCol, mix(vec3(0.2, 0.1, 0.17), vec3(1.3, 0.42, 0.2), near) * duskK, dusk);
    c = mix(c, iceCol, ice * (1.0 - 0.8 * deep));
    vec4 heap = cloudAt(d);
    float cover = heap.a, per = 1.0 / max(cover, 1e-3), lit = heap.r * per, open = heap.g * per, far = heap.b * per;
    // in shade a cloud is the sky's light on white: the air's blue with the sun's colour in it, a grey at its base, where less of the sky reaches
    vec3 shade = hor * 0.3 + top * 0.3 + sunCol * 0.22 + dot(hor, vec3(0.2126, 0.7152, 0.0722)) * 0.12 + vec3(0.012, 0.014, 0.02) * night;
    // (under a low sun a cloud's shade is a warm rose grey, the gold air's light in it, darker than the sky behind it; its flank toward the
    // sun and its base are lit, a peach. With the sky's blue as most of the shade the gold hour's heaps were grey-mauve slabs)
    shade = mix(shade, hor * 0.27 + top * 0.11 + sunCol * 0.16, lowSun * 0.9) * (0.5 + 0.62 * open);
    // toward the sun the light comes on through a heap's thin edge: a bright rim
    vec3 sunny = sunCol * (2.9 + 2.2 * pow(cs, 6.0)) * mix(1.0, 0.46, lowSun);
    vec3 cc = shade + sunny * lit * (0.3 + 0.7 * up) * up;
    // (away from a low sun they are dimmer, as the sky behind them is)
    cc *= 1.0 - 0.4 * lowSun * (1.0 - smoothstep(0.0, 0.5, near));
    // at the ember hour the low sun lights them from below: hot coral toward it and low down, rose further off, their tops dark against the blue
    vec3 lowLit = mix(vec3(0.34, 0.13, 0.19), vec3(1.5, 0.48, 0.17), near) * (0.25 + 0.75 * exp(-hi * 3.0));
    cc = mix(cc, mix(vec3(0.05, 0.05, 0.11), lowLit, 0.25 + 0.75 * lit) * duskK, dusk);
    // (the air between: a far heap fades into the horizon's colour, as the far town does. Under a low sun it fades into the sky behind it,
    // and less: the far heaps melt into the gold band, the near ones are grey shapes with lit edges over it)
    cc = mix(cc, mix(mix(hor, mid, smoothstep(0.0, 0.17, e)) * (1.0 + 0.2 * up), c, lowSun), far * (1.0 - 0.6 * lowSun));
    // at night the city's light falls on them from below, stronger where they lie low over it
    cc += (glow * 2.2 + mist * 0.4) * (1.1 - 0.6 * open) * exp(-hi * 8.0);
    // and the moon's from above: a slate blue on their tops and lit flanks over a base darker than the sky
    cc = mix(cc, cc * (0.55 + 0.3 * open), deep) + MOON_CLOUD * lit * (0.3 + 0.7 * open) * deep;
    // near the moon a cloud takes its silver
    cc += MOON_COL * (0.07 * pow(cm, 1400.0) + 0.012 * pow(cm, 120.0)) * deep;
    c = mix(c, cc, cover);
    disc *= 1.0 - cover;
    veil = cover;
  }
`;
