// The room's light on the PCs that stand at the walls (`src/features/room/light.md`, "The grid"). A machine shares its materials with the PC on the desk and changes them as
// it runs, so it takes no patch of its own as a rack does (`gridLit`). The light of a whole PC goes to every lit shader here: its box in the room, and what comes to
// it from the six sides at its foot and at its top. A pixel in one of the boxes takes that for its indirect diffuse light, and skips the window's stand-in light.
// With no PC at a wall each pixel does what it did. `arealoop.ts` imports this, before anything reads three's light chunks.
import { ShaderChunk, ShaderLib } from 'three';
import type * as threeTypes from 'three';

/** The machines at the walls that draw in full at one time: the one in focus, the one before it and the one that is built. */
export const PCS = 3;
/** The packed colours of one PC: six sides (+x, -x, +y, -y, +z, -z), each at the foot and at the top. */
export const SIDES = 12;

/** A stand-in light has this decay (`STAND_IN_DECAY` of `lightmapapply.ts`, which reads the chunks this file changes). */
const DECAY = 0.8;

// (typed arrays: three copies a uniform of a material's kind by reference then, as in `roomshade.ts`)
const COUNT = new Float32Array(4),
  BOXES = new Float32Array(8 * PCS),
  LIGHT = new Uint32Array(SIDES * PCS);

/** The colour in one number: three parts of 9 bits and their one exponent. */
export function packLight({ r, g, b }: Readonly<threeTypes.RGB>): number {
  const top = Math.max(r, g, b, 0);
  if (top < 2 ** -24) {
    return 0;
  }
  const power = Math.floor(Math.log2(top)),
    e = Math.min(31, Math.max(0, power + 16)),
    by = 2 ** (24 - e),
    part = (v: number): number => Math.min(511, Math.round(Math.max(0, v) * by));
  return ((e << 27) | (part(b) << 18) | (part(g) << 9) | part(r)) >>> 0;
}

/** A PC at a wall: its box in the room, and its packed light. */
export interface LitPc {
  box: threeTypes.Box3;
  light: ArrayLike<number>;
}

/** The PCs that take their own light from now on (the first `PCS` of them). */
export function lightPcs(pcs: readonly LitPc[]): void {
  COUNT[0] = Math.min(PCS, pcs.length);
  for (const [i, { box, light }] of pcs.slice(0, PCS).entries()) {
    box.min.toArray(BOXES, 8 * i);
    box.max.toArray(BOXES, 8 * i + 4);
    LIGHT.set(light, SIDES * i);
  }
}

ShaderChunk.lights_pars_begin += /* glsl */ `
#ifdef STANDARD
vec3 pcColour( const in uint v ) {
  return vec3( v & 511u, ( v >> 9 ) & 511u, ( v >> 18 ) & 511u ) * exp2( float( v >> 27 ) - 24.0 );
}
// the light at the height h (0 the foot, 1 the top) of a PC, on a surface that looks along n; a, b, c: its packed colours
vec3 pcCube( const in uvec4 a, const in uvec4 b, const in uvec4 c, const in float h, const in vec3 n ) {
  uvec2 x = n.x > 0.0 ? a.xy : a.zw, y = n.y > 0.0 ? b.xy : b.zw, z = n.z > 0.0 ? c.xy : c.zw;
  vec3 k = n * n;
  return k.x * mix( pcColour( x.x ), pcColour( x.y ), h ) + k.y * mix( pcColour( y.x ), pcColour( y.y ), h ) + k.z * mix( pcColour( z.x ), pcColour( z.y ), h );
}
uniform vec4 uPcCount;
uniform vec4 uPcBox[ ${2 * PCS} ];
uniform uvec4 uPcLight[ ${(SIDES / 4) * PCS} ];
// the PC at a wall whose box the pixel is in, or -1
int pcAt( const in vec3 at ) {
  int here = - 1;
  if ( uPcCount.x > 0.0 ) {
    vec3 p = cameraPosition + ( vec4( at, 0.0 ) * viewMatrix ).xyz;
    for ( int i = 0; i < ${PCS}; i ++ ) {
      if ( float( i ) < uPcCount.x && all( greaterThan( p, uPcBox[ 2 * i ].xyz ) ) && all( lessThan( p, uPcBox[ 2 * i + 1 ].xyz ) ) ) here = i;
    }
  }
  return here;
}
vec3 pcLight( const in int i, const in vec3 at, const in vec3 normal ) {
  float y = cameraPosition.y + ( vec4( at, 0.0 ) * viewMatrix ).y, y0 = uPcBox[ 2 * i ].y;
  return pcCube( uPcLight[ 3 * i ], uPcLight[ 3 * i + 1 ], uPcLight[ 3 * i + 2 ], ( y - y0 ) / ( uPcBox[ 2 * i + 1 ].y - y0 ), ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
#endif`;

/** Adds to a chunk of three's; a new three with other words in it throws here, at load. */
function after(name: 'lights_fragment_begin' | 'lights_fragment_maps', line: string, more: string): void {
  const was = ShaderChunk[name];
  if (!was.includes(line)) {
    throw new Error(`PC light: three's ${name} has no ${line}`);
  }
  ShaderChunk[name] = was.replace(line, `${line}\n${more}`);
}
// (a far PC has its light with its copy, and says so by `PC_LIT` and `PC_HERE`: `far/look.ts`)
// (what reads the room's grid or a light map by itself is no part of a PC)
const OWN = 'defined( STANDARD ) && ! defined( USE_LIGHTMAP ) && ! defined( GRID_LIT )';
after(
  'lights_fragment_begin',
  'vec3 geometryPosition = - vViewPosition;',
  `#if ${OWN}
  #ifdef PC_LIT
  int pcHere = PC_HERE;
  #else
  int pcHere = pcAt( geometryPosition );
  #endif
#endif`,
);
after(
  'lights_fragment_begin',
  'getSpotLightInfo( spotLight, geometryPosition, directLight );',
  `#if ${OWN}
    if ( pcHere >= 0 && abs( spotLight.decay - ${DECAY.toFixed(3)} ) < 0.001 ) { directLight.color = vec3( 0.0 ); directLight.visible = false; }
    #endif`,
);
after(
  'lights_fragment_maps',
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  `#if ${OWN}
      #ifdef PC_LIT
      if ( pcHere >= 0 ) iblIrradiance = PC_LIT;
      #else
      if ( pcHere >= 0 ) iblIrradiance = pcLight( pcHere, geometryPosition, geometryNormal );
      #endif
      #endif`,
);

const UNIFORMS = { uPcCount: { value: COUNT }, uPcBox: { value: BOXES }, uPcLight: { value: LIGHT } };
/** The names of these uniforms: all materials share their values. */
export const PC_LIGHT = Object.keys(UNIFORMS);
for (const name of ['standard', 'physical']) {
  Object.assign(ShaderLib[name]?.uniforms ?? {}, UNIFORMS);
}
