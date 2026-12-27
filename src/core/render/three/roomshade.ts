// The shade of the room's two large flats, for the lights with no shadow map: the desk's top, and the back wall round its window. Without it a
// lamp whose shadow is off (Low, Medium, a step down of auto-adjust) shines through the desk: the sockets under it turned orange. The answer is
// exact at every tier and costs no map: one line from the pixel to the light, cut with two planes. A light with a map keeps the map's shadow.
// The strip light under the desk is here too, for when the lamp cap takes its area light out: what has no light map took none of its light, so
// the sockets were cyan at High and brown at Low by night. `arealoop.ts` imports this and calls it in three's light loop.
import { ShaderChunk, ShaderLib } from 'three';

/** A rectangle in the world: along x, and along the plane's other way. */
export interface Flat {
  x0: number;
  x1: number;
  lo: number;
  hi: number;
}

/** The desk's top as the light meets it from above: its underside is at the height `y`, and `lo` and `hi` are its z. */
export type DeskFlat = Flat & { y: number };

// (typed arrays: three copies a uniform of a material's kind by reference then, so one write is seen by every material)
const DESK = new Float32Array(4),
  HEIGHTS = new Float32Array(4),
  GAP = new Float32Array(4),
  PIER = new Float32Array(4),
  STRIP = new Float32Array(4),
  STRIP_COLOUR = new Float32Array(3);
const UNIFORMS = {
  uDeskFlat: { value: DESK },
  uFlatHeights: { value: HEIGHTS },
  uWindowGap: { value: GAP },
  uWindowPier: { value: PIER },
  uDeskStrip: { value: STRIP },
  uDeskStripColour: { value: STRIP_COLOUR },
};

/** Sets the desk's top: the room calls it before each draw, as the desk is as high and as wide as its PC asks. */
export function shadeByDesk(d: DeskFlat): void {
  DESK.set([d.x0, d.x1, d.lo, d.hi]);
  HEIGHTS[0] = d.y;
}

/**
 * Sets the back wall, its room face at z 0 and `thick` deep: light from outside comes in by `gap` alone, less the column `pier` in it. Without
 * a call the wall gives no shade.
 */
export function shadeByWall(gap: Flat, pier: { x0: number; x1: number }, thick: number): void {
  GAP.set([gap.x0, gap.x1, gap.lo, gap.hi]);
  PIER.set([pier.x0, pier.x1]);
  HEIGHTS[1] = thick;
}

/**
 * Sets the stand-in for an area light that is a strip along x and shines down, from `x0` to `x1` at the height `y` and the depth `z`: `colour`
 * is the light's colour times its level and its width, black while the light itself is in the scene.
 */
export function standInStrip(
  at: { x0: number; x1: number; y: number; z: number },
  colour: { r: number; g: number; b: number },
): void {
  STRIP.set([at.x0, at.x1, at.y, at.z]);
  STRIP_COLOUR.set([colour.r, colour.g, colour.b]);
}

/** The edge of a shade is this wide (units), and wider by this much of the way from the flat to the pixel: about as the maps' at High. */
const SOFT = 60,
  WIDER = 0.03;

ShaderChunk.lights_pars_begin += /* glsl */ `
uniform vec4 uDeskFlat, uFlatHeights, uWindowGap, uWindowPier, uDeskStrip;
uniform vec3 uDeskStripColour;
// how far inside the rectangle r (x0, x1, lo, hi) the point p is, below 0 outside
float inFlat( const in vec2 p, const in vec4 r ) {
  return min( min( p.x - r.x, r.y - p.x ), min( p.y - r.z, r.w - p.y ) );
}
// the share of a light that comes to the pixel past the desk's top and the back wall; both from the eye, l the whole way to the light
float roomShade( const in vec3 at, const in vec3 l ) {
  vec3 p = ( vec4( at - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz, d = ( vec4( l, 0.0 ) * viewMatrix ).xyz;
  float far = length( l ), lit = 1.0;
  float up = uFlatHeights.x - p.y;
  if ( uDeskFlat.y > uDeskFlat.x && up > 0.0 && d.y > up ) {
    float t = up / d.y, soft = ${SOFT.toFixed(1)} + ${WIDER.toFixed(3)} * t * far;
    lit *= 1.0 - smoothstep( - soft, soft, inFlat( p.xz + d.xz * t, uDeskFlat ) );
  }
  if ( uWindowGap.y > uWindowGap.x && p.z > 0.0 && p.z + d.z < - uFlatHeights.y ) {
    float t = - p.z / d.z, soft = ${SOFT.toFixed(1)} + ${WIDER.toFixed(3)} * t * far;
    vec2 near = p.xy + d.xy * t, outer = near - d.xy * uFlatHeights.y / d.z;
    lit *= smoothstep( - soft, soft, min( inFlat( near, uWindowGap ), inFlat( outer, uWindowGap ) ) );
    lit *= 1.0 - smoothstep( - soft, soft, min( near.x - uWindowPier.x, uWindowPier.y - near.x ) );
  }
  return lit;
}
// the desk's strip as a line light, worked out in closed form: a share of the surface's own colour
vec3 deskStrip( const in vec3 at, const in vec3 normal ) {
  if ( uDeskStripColour.g == 0.0 ) return vec3( 0.0 );
  vec3 p = ( vec4( at - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz, n = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
  vec2 toL = uDeskStrip.zw - p.yz;
  if ( toL.x <= 0.0 ) return vec3( 0.0 );
  // (no nearer than about its half width: it is no thin line there)
  float d = max( length( toL ), 800.0 ), a = uDeskStrip.x - p.x, b = uDeskStrip.y - p.x, ra = d * d + a * a, rb = d * d + b * b;
  // the line's form factor: the part square to the line, and the part along it
  float across = dot( n.yz, toL / d ) * 0.5 * ( b / rb - a / ra + ( atan( b / d ) - atan( a / d ) ) / d );
  float along = n.x * d * 0.5 * ( 1.0 / ra - 1.0 / rb );
  return uDeskStripColour * RECIPROCAL_PI * toL.x / d * max( across + along, 0.0 );
}`;

for (const name of ['lambert', 'phong', 'toon', 'standard', 'physical']) {
  const kind = ShaderLib[name];
  if (!kind) {
    throw new Error(`room shade: three has no ${name} shader`);
  }
  Object.assign(kind.uniforms, UNIFORMS);
}
