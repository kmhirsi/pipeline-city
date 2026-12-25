// The shaders of the light in the copper (`tracelight.ts`). A packet has a place in time, not only in space: each point of a lane knows when the
// packet's head passes it, glows up just before, and dies away after. So the head is smooth, the tail drains by itself into the pad, and the packet
// starts and lands softly. The colours go out linear, under the bloom's threshold, and the mesh blends by the brighter of two (`tracelight.ts`):
// lanes side by side never add up, so a wide bundle stays separate lines in their own colour.
import { FADE_MS } from '../../wiring/busflow';

/** The packets a lane holds at once: a new one takes the oldest's place. */
export const SLOTS = 8;

export const VERT = /* glsl */ `
attribute vec3 aSide;
attribute vec4 aWay, aLook;
uniform highp sampler2D uData;
uniform float uPixel, uHalo, uT;
varying float vS, vD, vF, vIn;
flat varying vec3 vShape;
flat varying int vRow;
void main() {
  vRow = int(aLook.x + 0.5);
  vec4 lane = texelFetch(uData, ivec2(0, vRow), 0);
  vec3 p = position;
  float px = uPixel * max(-(modelViewMatrix * vec4(p, 1.0)).z, 1.0);
  float core = max(aLook.y, 0.6 * px), glow = max(uHalo, step(0.01, uHalo) * 1.5 * px);
  float reach = min(aLook.z + core + glow * 2.0 + px, aLook.w);
  p.xy += aSide.xy * aSide.z * reach;
  vec2 along = vec2(-aSide.y, aSide.x);
  p.xy += along * aWay.y * reach;
  vS = aWay.x;
  vIn = aWay.z + aWay.y * reach;
  vD = aSide.z * reach;
  vF = aSide.z;
  vShape = vec3(aLook.y, aLook.z, aWay.w);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  // nothing on this lane now: no pixel of it is drawn
  if (lane.y <= 0.0 && lane.w < uT) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const FRAG = /* glsl */ `
uniform highp sampler2D uData;
uniform float uT, uHalo, uGain;
uniform vec3 uPower;
varying float vS, vD, vF, vIn;
flat varying vec3 vShape;
flat varying int vRow;

vec3 tint(float rgb) {
  vec3 c = floor(mod(rgb / vec3(65536.0, 256.0, 1.0), 256.0)) / 255.0;
  return pow(c, vec3(2.2));
}

// the light of one packet here: x the glow it leaves, y its hot head
vec2 packet(vec4 run, float y, float seed) {
  float s = run.z > 0.0 ? y : 1.0 - y;
  // when the head passes: slow at both ends, quick between
  float pass = run.y * mix(s, acos(clamp(1.0 - 2.0 * s, -1.0, 1.0)) / 3.14159265, 0.5);
  float ago = uT - run.x - pass - seed * 16.0;
  float tail = ago < 0.0 ? exp(-ago * ago / 260.0) : (0.7 * exp(-ago / 60.0) + 0.3 * exp(-ago / 150.0)) * pow(max(0.0, 1.0 - ago / ${FADE_MS.toFixed(1)}), 1.5);
  float hot = ago < 0.0 ? tail : exp(-ago * ago / 400.0);
  return vec2(tail, hot) * abs(run.z);
}

void main() {
  vec4 lane = texelFetch(uData, ivec2(0, vRow), 0);
  float px = max(fwidth(vD), 1e-3), past = max(0.0, max(-vIn, vIn - vShape.z));
  float d = length(vec2(abs(abs(vD) - vShape.y), past));
  // the strand, never finer than a pixel (dimmer there instead, so a far bundle does not shimmer), rounder than flat
  float w = max(vShape.x, 0.5 * px), k = d / w;
  float core = (1.0 - smoothstep(w - 0.5 * px, w + 0.5 * px, d)) * mix(1.0, 0.5, min(1.0, k * k)) * mix(1.0, vShape.x / w, 0.6);
  // its glow on the mask
  float h = max(uHalo, 1.5 * px);
  float halo = uHalo > 0.0 ? 0.12 * exp(-d * d / (h * h)) * (1.0 - smoothstep(0.5, 1.0, abs(vF))) : 0.0;

  vec3 col = vec3(0.0);
  if (lane.y != 0.0) {
    col = uPower * max(lane.y, 0.0) * (0.3 * core + 0.7 * halo);
  } else {
    float y = clamp(vS / lane.x, 0.0, 1.0);
    // (a lane too close to its neighbours to be seen apart is dark: every second one, then every fourth, keeps the light, see wiring/thinning.ts)
    float keep = smoothstep(2.4, 3.6, floor(lane.z) / px);
    // (the copper by a pad holds the light a moment: the packet lands there)
    float pad = 1.0 + 0.2 * exp(-min(vS, lane.x - vS) / 45.0);
    for (int i = 1; i <= ${SLOTS}; i++) {
      vec4 run = texelFetch(uData, ivec2(i, vRow), 0);
      if (run.y <= 0.0) continue;
      vec2 g = packet(run, y, fract(lane.z)) * keep;
      vec3 t = tint(run.w);
      // (only the head goes toward white, and only as bright as its own colour: a control signal's head stays dim)
      vec3 head = mix(t, vec3(max(t.r, max(t.g, t.b))), 0.35);
      col = max(col, t * g.x * pad * (0.7 * core + halo) + head * g.y * (0.6 * core + 0.6 * halo));
    }
  }
  gl_FragColor = vec4(col * uGain, 1.0);
}`;
