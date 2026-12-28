// The colours of the far PC's picture (docs/render/farpc.md "The picture"): one shader that writes a material's own values, unlit, for all the materials of a
// machine. What each corner has of them goes on the corners (`paint.ts`), the rest is here.
import { DoubleSide, FrontSide, GLSL3, ShaderMaterial, Texture } from 'three';
import type * as threeTypes from 'three';
import { FINISH } from '@/core/render/three/artfinish';
import { LAMP } from './read';

const VERT = /* glsl */ `
in vec4 aTone;
in vec4 aFace;
out vec2 vUv;
out vec3 vN;
flat out vec4 vTone;
flat out float vMetal;
void main() {
  vUv = uv;
  vN = aFace.xyz;
  vTone = aTone;
  vMetal = aFace.w;
  gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
}`;

/** The metal and the gloss that a sheet of art takes from its colours, as `artfinish.ts` has them; the holes of a perforated sheet, as `casekit/sheets.ts` has them. */
const FRAG = /* glsl */ `
layout(location = 0) out vec4 oTone;
layout(location = 1) out vec4 oFace;
layout(location = 2) out vec4 oLight;
in vec2 vUv;
in vec3 vN;
flat in vec4 vTone;
flat in float vMetal;
uniform sampler2D uMap;
uniform vec4 uLight;
uniform vec4 uArt;
uniform vec4 uMode;
uniform float uCut;
uniform vec3 uRight;
uniform vec3 uUp;
float warmth( vec3 s, float mx ) {
  return smoothstep( 0.02, 0.12, s.r - s.b ) * ( 1.0 - smoothstep( 0.25, 0.45, s.r - s.g ) ) * smoothstep( 0.12, 0.3, mx );
}
void main() {
  vec3 tone = vTone.rgb * vTone.rgb;
  float alpha = 1.0, rough = vTone.a, metal = vMetal;
  vec3 light = uLight.rgb;
  if ( uMode.x > 0.5 ) {
    vec4 t = texture( uMap, vUv );
    if ( uMode.y > 0.5 ) t.rgb = mix( pow( t.rgb * 0.9478672986 + 0.0521327014, vec3( 2.4 ) ), t.rgb * 0.0773993808, vec3( lessThanEqual( t.rgb, vec3( 0.04045 ) ) ) );
    if ( uMode.x > 1.5 ) {
      t = vec4( t.rgb * 0.55, 1.0 );
    }
    alpha = t.a;
    if ( uMode.w > 0.5 ) light *= t.rgb;
    if ( uMode.w < 1.5 ) tone *= t.rgb;
  }
  if ( alpha < uCut ) discard;
  // (a print with a soft edge: a share of its pixels)
  vec2 cell = mod( gl_FragCoord.xy, 2.0 );
  if ( uCut < 0.0 && alpha < 0.2 + 0.2 * ( cell.x + 2.0 * abs( cell.x - cell.y ) ) ) discard;
  if ( uArt.x > 0.0 ) {
    vec3 s = pow( max( tone, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) );
    float mx = max( s.r, max( s.g, s.b ) ), mn = min( s.r, min( s.g, s.b ) ), sat = mx > 0.0 ? ( mx - mn ) / mx : 0.0;
    metal = warmth( s, mx ) * uArt.y;
    float ink = ( 1.0 - smoothstep( 0.1, 0.35, sat ) ) * smoothstep( 0.3, 0.6, mx );
    rough = mix( mix( uArt.x, 0.62, ink ), 0.38, metal );
    light *= 1.0 - metal;
  }
  vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  oTone = vec4( sqrt( tone ), 1.0 );
  oFace = vec4( dot( n, uRight ) * 0.5 + 0.5, dot( n, uUp ) * 0.5 + 0.5, rough, metal );
  // (what it is: 0 a plain part, 1 art; a quarter toward the other if it goes dark with the machine)
  oLight = vec4( light, uArt.x > 0.0 ? 1.0 - 0.25 * uMode.z : 0.25 * uMode.z );
}`;

/** Which way the picture under way is taken: every ink reads it. */
export interface Facing {
  right: { value: threeTypes.Vector3 };
  up: { value: threeTypes.Vector3 };
}

const EMPTY = new Texture();

/** The full light of each lamp, whatever it shows now: the strip's is its colour in the table. */
const FULL: Readonly<Record<number, number | undefined>> = { [LAMP.strip]: 1, [LAMP.error]: 1.5, [LAMP.disk]: 1.6 };

/** The light a material gives. */
function lightOf(m: threeTypes.MeshStandardMaterial, lamp: number): [number, number, number, number] {
  if (lamp === LAMP.strip) {
    return [1, 1, 1, 1];
  }
  const k = FULL[lamp] ?? m.emissiveIntensity;
  return [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k, 1];
}

/** How a picture is read: 0 none, 1 plain, 2 the holes of a perforated sheet. */
function mapMode(m: threeTypes.MeshStandardMaterial): number {
  if (!m.map && !m.emissiveMap) {
    return 0;
  }
  return m.customProgramCacheKey().startsWith('perf-fade') ? 2 : 1;
}

/** A light that a picture shapes: 1 over a surface with the same picture, 2 a picture of the light alone. */
function litBy(m: threeTypes.MeshStandardMaterial): number {
  if (!m.emissiveMap) {
    return 0;
  }
  return m.map ? 1 : 2;
}

/** The finish of a sheet of art, by its relief. */
const artOf = (m: threeTypes.MeshStandardMaterial): [number, number, number, number] => {
  const f = m.customProgramCacheKey().startsWith('art-finish')
    ? (Object.values(FINISH).find((x) => x.bump === m.bumpScale) ?? FINISH.board)
    : undefined;
  return f ? [f.gloss, f.metal, 0, 0] : [0, 0, 0, 0];
};

/** The ink of a material as it is now: its light at full (`lamp`), and `dim`, if it goes dark with the machine. */
export function inkOf(
  m: threeTypes.MeshStandardMaterial,
  facing: Facing,
  how: { lamp: number; dim: boolean },
): ShaderMaterial {
  const map = m.map ?? m.emissiveMap,
    raw = Boolean(m.defines && 'DECODE_VIDEO_TEXTURE' in m.defines),
    soft = m.transparent && m.map ? -1 : 0;
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: m.side === DoubleSide ? DoubleSide : FrontSide,
    polygonOffset: m.polygonOffset || m.transparent,
    polygonOffsetFactor: m.polygonOffset ? m.polygonOffsetFactor : -1,
    polygonOffsetUnits: m.polygonOffset ? m.polygonOffsetUnits : -1,
    uniforms: {
      uMap: { value: map ?? EMPTY },
      uLight: { value: lightOf(m, how.lamp) },
      uArt: { value: artOf(m) },
      uMode: { value: [mapMode(m), raw ? 1 : 0, how.dim ? 1 : 0, litBy(m)] },
      uCut: { value: m.alphaTest > 0 ? m.alphaTest : soft },
      uRight: facing.right,
      uUp: facing.up,
    },
  });
}
