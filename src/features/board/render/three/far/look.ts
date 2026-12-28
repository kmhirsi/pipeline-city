// How a far PC draws (docs/render/farpc.md "The look"): the machine's own PBR light on the values of the atlas, and what changes in it from a row of its state (`Row`):
// no mesh and no picture changes with the machine.
import { MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking } from 'three';
import type * as threeTypes from 'three';

/** What a corner reads: its piece's kind, a rotor's hub (or the fins of a stack: `Comb`), and the row of its machine (`aState`: running, the fans' angle, the error light, the disk's; `aStrip`: the front strip's light and how far the PC has come in; `aFans`: how fast the fans turn). */
const VERT_PARS = /* glsl */ `
attribute vec4 aKind;
attribute vec4 aHub;
attribute vec4 aState;
attribute vec4 aStrip;
attribute float aFans;
attribute uvec4 aLightX;
attribute uvec4 aLightY;
attribute uvec4 aLightZ;
attribute vec2 aUv;
uniform vec2 uFarTall;
flat varying uvec4 vLightX;
flat varying uvec4 vLightY;
flat varying uvec4 vLightZ;
varying float vFarHigh;
varying vec2 vFarUv;
flat varying vec3 vFarR;
flat varying vec3 vFarU;
flat varying vec3 vFarB;
flat varying vec3 vFarLight;
flat varying vec3 vFarIs;
varying vec3 vFarN;
varying vec3 vFarComb;
vec3 farAxis( float a ) { return vec3( a < 0.5, a > 0.5 && a < 1.5, a > 1.5 ); }
vec3 farTurn( vec3 v, vec3 k, float t ) { float c = cos( t ), s = sin( t ); return v * c + cross( k, v ) * s + k * dot( k, v ) * ( 1.0 - c ); }
`;
/** The frame of the piece: right, up and out, as the picture was taken (`sides`), turned with the rotor. */
const FRAME = /* glsl */ `
float farA = floor( aKind.x * 0.5 ), farS = mod( aKind.x, 2.0 ) > 0.5 ? -1.0 : 1.0;
vec3 farP = farAxis( mod( farA + 1.0, 3.0 ) ), farQ = farAxis( mod( farA + 2.0, 3.0 ) );
vec3 farB = farAxis( farA ) * farS, farR = farS > 0.0 ? farP : farQ, farU = farS > 0.0 ? farQ : farP;
if ( aKind.w > 0.5 ) { farR = farTurn( farR, farAxis( farA ), aState.y * aHub.w ); farU = farTurn( farU, farAxis( farA ), aState.y * aHub.w ); }
vec3 objectNormal = farB;
`;
const PLACE = /* glsl */ `
vec3 transformed = aKind.w > 0.5 ? aHub.xyz + farTurn( position - aHub.xyz, farAxis( floor( aKind.x * 0.5 ) ), aState.y * aHub.w ) : position;
vFarUv = aUv;
vFarComb = aKind.z > 3.5 ? vec3( ( dot( position, farAxis( floor( aKind.x * 0.5 ) ) ) - aHub.x ) / aHub.y, aHub.zw ) : vec3( 0.0 );
`;
const VIEWED = /* glsl */ `
#include <defaultnormal_vertex>
#ifdef USE_INSTANCING
  mat3 farM = normalMatrix * mat3( instanceMatrix );
#else
  mat3 farM = normalMatrix;
#endif
vFarR = normalize( farM * farR );
vFarU = normalize( farM * farU );
vFarB = normalize( farM * farB );
vFarN = farM * normal;
vFarLight = aKind.y < 0.5 ? vec3( aState.x ) : aKind.y < 1.5 ? aStrip.rgb : vec3( aKind.y < 2.5 ? aState.z : aKind.y < 3.5 ? aState.w : aFans );
vFarIs = vec3( aKind.z, aState.x, aStrip.a );
vLightX = aLightX;
vLightY = aLightY;
vLightZ = aLightZ;
vFarHigh = clamp( ( position.y - uFarTall.x ) / ( uFarTall.y - uFarTall.x ), 0.0, 1.0 );
`;

const FRAG_PARS = /* glsl */ `
uniform sampler2D uTone;
uniform sampler2D uFace;
uniform sampler2D uLight;
varying vec2 vFarUv;
flat varying vec3 vFarR;
flat varying vec3 vFarU;
flat varying vec3 vFarB;
flat varying vec3 vFarLight;
flat varying vec3 vFarIs;
varying vec3 vFarN;
varying vec3 vFarComb;
flat varying uvec4 vLightX;
flat varying uvec4 vLightY;
flat varying uvec4 vLightZ;
varying float vFarHigh;
// the room's light on a PC at a wall (pclight.ts) comes with the copy; none: the PC is on the desk or the bench
#define PC_HERE ( vLightX != uvec4( 0u ) || vLightY != uvec4( 0u ) || vLightZ != uvec4( 0u ) ? 0 : - 1 )
#define PC_LIT pcCube( vLightX, vLightY, vLightZ, vFarHigh, ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz )
// a swatch is one colour, the mean of its picture (the third level: 4 x 4 texels)
vec4 farAt( sampler2D t, bool swatch ) { return swatch ? textureLod( t, vFarUv, 2.0 ) : texture2D( t, vFarUv ); }
// how much of a row of fins lies before x (pitches; a fin takes d of each)
float farFinsTo( float x, float d ) { return floor( x ) * d + min( fract( x ), d ); }
// a 4 x 4 grid of thresholds: as the PC comes in, more and more of its pixels show
float farGrid( vec2 p ) {
  vec2 a = mod( p, 2.0 ), b = mod( floor( p * 0.5 ), 2.0 );
  return ( 4.0 * ( 3.0 * a.y + 2.0 * a.x - 4.0 * a.x * a.y ) + 3.0 * b.y + 2.0 * b.x - 4.0 * b.x * b.y + 0.5 ) / 16.0;
}
`;
const SURFACE = /* glsl */ `
if ( vFarIs.z < 1.0 && farGrid( gl_FragCoord.xy ) > vFarIs.z ) discard;
bool farComb = vFarIs.x > 3.5, farSwatch = farComb || abs( vFarIs.x - 2.0 ) < 0.5;
// (an edge covers its whole pixel: a light behind it is so bright that a tenth of a pixel of it would draw a line)
vec4 farTone = farAt( uTone, farSwatch ), farFace = farAt( uFace, farSwatch ), farLit = farAt( uLight, farSwatch );
// (how the atlas keeps a light: atlas.ts)
farLit.rgb /= max( 1.0 - max( farLit.r, max( farLit.g, farLit.b ) ), 1e-3 );
// (a cloth thinner than a pixel would glitter)
if ( farSwatch ) farFace.b = mix( 1.0, farFace.b, farFace.a );
// (what it is: ink.ts. A pixel of some art and some plain parts has a share of the art's finish)
float farArt = clamp( farLit.a * 2.0 - 0.5, 0.0, 1.0 ), farDim = step( abs( abs( farLit.a - 0.5 ) - 0.25 ), 0.125 );
diffuseColor = vec4( farTone.rgb * farTone.rgb * mix( 1.0 - 0.5 * farDim, 1.0, vFarIs.y ) * ( vFarIs.x > 2.5 && ! farComb ? 0.6 : 1.0 ), vFarIs.x > 0.5 && vFarIs.x < 1.5 ? min( 1.0, farTone.a + 0.5 * fwidth( farTone.a ) ) : 1.0 );
`;
const NORMAL = /* glsl */ `
vec2 farN = farFace.xy * 2.0 - 1.0;
normal = farSwatch ? normalize( vFarN ) : normalize( vFarR * farN.x + vFarU * farN.y + vFarB * sqrt( max( 0.02, 1.0 - dot( farN, farN ) ) ) );
// (fins: their edges, and between them the side of the next one, as far down as the eye gets; then the dark)
if ( farComb ) {
  vec3 farV = normalize( vViewPosition );
  float farW = max( fwidth( vFarComb.x ), 1e-4 ), farD = vFarComb.y,
    farEdge = clamp( ( farFinsTo( vFarComb.x + 0.5 * farW, farD ) - farFinsTo( vFarComb.x - 0.5 * farW, farD ) ) / farW, 0.0, 1.0 ),
    farSide = dot( vFarB, farV ),
    farReach = ( 1.0 - farD ) * abs( dot( normal, farV ) ) / max( abs( farSide ), 1e-3 );
  normal = normalize( mix( vFarB * ( farSide < 0.0 ? -1.0 : 1.0 ), normal, farEdge ) );
  diffuseColor.rgb *= mix( 0.85 * min( 1.0, vFarComb.z / farReach ), 1.0, farEdge );
}
`;
/**
 * A sheet of art keeps its light with the machine off: a faint one, by its colour (a lamp in the same texel goes out). The window's glass holds each glow of the
 * room to a strength by the material's own (`glowroom.ts`): here that strength is the most that a light gives; at 1 the lights are as they are.
 */
const LIGHT = /* glsl */ `
totalEmissiveRadiance = vFarLight * farLit.rgb + ( 1.0 - vFarIs.y ) * min( farLit.rgb, farArt * 0.1 * diffuseColor.rgb );
if ( emissive.r < 1.0 ) totalEmissiveRadiance *= min( 1.0, emissive.r / max( 1e-4, max( totalEmissiveRadiance.r, max( totalEmissiveRadiance.g, totalEmissiveRadiance.b ) ) ) );
`;
/** The finish of the art (`artfinish.ts`): its mask takes little of the room's light, its metal a lot. */
const ART_ROOM = /* glsl */ `
#include <lights_fragment_maps>
iblIrradiance *= mix( 1.0, 0.45, farArt );
radiance = mix( radiance, min( radiance * mix( 0.25, 1.5, farFace.a ), vec3( 0.8 ) ), farArt );
`;
const ART_LAMPS = /* glsl */ `
#include <lights_fragment_end>
reflectedLight.directSpecular *= mix( 1.0, mix( 0.3, 0.45, farFace.a ), farArt );
`;

/** `s` with each `#include <name>` replaced. Throws when it has none of a name: three's shader changed. */
function put(s: string, parts: Readonly<Record<string, string>>): string {
  let out = s;
  for (const [name, code] of Object.entries(parts)) {
    const from = `#include <${name}>`;
    if (!out.includes(from)) {
      throw new Error(`far PC: no ${name} in three's shader`);
    }
    out = out.replace(from, code);
  }
  return out;
}

/** The body's material on the three pictures of its atlas. `tall`: the case's foot and its top. */
export function bodyLook(
  [tone, face, light]: readonly threeTypes.Texture[],
  tall: readonly [number, number],
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    roughness: 1,
    metalness: 1,
    emissive: 0xff_ff_ff,
    alphaTest: 0.5,
    alphaToCoverage: true,
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTone: { value: tone }, uFace: { value: face }, uLight: { value: light } });
    sh.uniforms['uFarTall'] = { value: tall };
    sh.vertexShader = put(sh.vertexShader, {
      common: `#include <common>\n${VERT_PARS}`,
      beginnormal_vertex: FRAME,
      begin_vertex: PLACE,
      defaultnormal_vertex: VIEWED,
    });
    sh.fragmentShader = put(sh.fragmentShader, {
      common: `#include <common>\n${FRAG_PARS}`,
      map_fragment: SURFACE,
      roughnessmap_fragment: 'float roughnessFactor = farFace.b;',
      metalnessmap_fragment: 'float metalnessFactor = farFace.a;',
      normal_fragment_maps: NORMAL,
      emissivemap_fragment: LIGHT,
      lights_fragment_maps: ART_ROOM,
      lights_fragment_end: ART_LAMPS,
    });
  };
  m.customProgramCacheKey = () => 'far-body';
  return m;
}

/** The body in a shadow map: its holes let the light through (the window of the case is one). */
export function bodyDepth([tone]: readonly threeTypes.Texture[]): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTone: { value: tone } });
    sh.vertexShader = put(sh.vertexShader, {
      common: '#include <common>\nattribute vec4 aKind;\nattribute vec2 aUv;\nvarying vec3 vFarAt;',
      begin_vertex: '#include <begin_vertex>\nvFarAt = vec3( aUv, aKind.z );',
    });
    sh.fragmentShader = put(sh.fragmentShader, {
      common: '#include <common>\nuniform sampler2D uTone;\nvarying vec3 vFarAt;',
      map_fragment: 'if ( vFarAt.z > 0.5 && vFarAt.z < 1.5 && texture2D( uTone, vFarAt.xy ).a < 0.5 ) discard;',
    });
  };
  m.customProgramCacheKey = () => 'far-depth';
  return m;
}
