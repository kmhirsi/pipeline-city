// A light shaped as an elbow: two straight strips that meet in a corner, one along world -x and one along world -y (a case's light strips along
// its top and its front edge). It is one of three's point lights with a mark (`decay` below 0), so it costs what a point light costs: a pixel
// takes the light of the nearest point of each strip as one light. So it is soft, brightest by the strips, and has no hot spot.
// Import this before a program links: it patches three's point light function.
import { ShaderChunk } from 'three';
import type * as threeTypes from 'three';

/** How near a strip its light is about even (units): at this distance it is half as strong as on the strip. */
const SOFT = 2200,
  /** Nearer than about this it fades out again. */
  NEAR = 1000,
  /** How far behind the strips it reaches: past the deepest case's back, short of the wall behind a shallow one. */
  DEEP = 4000,
  /** How far before them: to the case's glass. */
  AHEAD = 900;

// (three's build has other white space than its source)
const HEAD = /out IncidentLight light \) \{\s+vec3 lVector = pointLight\.position - geometryPosition;/u;
if (!HEAD.test(ShaderChunk.lights_pars_begin)) {
  throw new Error('elbow light: three has no point light function to patch');
}
ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(
  HEAD,
  /* glsl */ `out IncidentLight light ) {
    if ( pointLight.decay < 0.0 ) {
      // (the corner's way from here; the world's x and y as the eye sees them)
      vec3 corner = pointLight.position - geometryPosition, ax = viewMatrix[ 0 ].xyz, ay = viewMatrix[ 1 ].xyz;
      vec3 a = corner - ax * clamp( dot( corner, ax ), 0.0, - pointLight.decay );
      vec3 b = corner - ay * clamp( dot( corner, ay ), 0.0, pointLight.distance );
      vec2 d2 = vec2( dot( a, a ), dot( b, b ) ) + 1.0;
      // (less right at a strip: it glows by itself, and its light on what holds it would be a white spark)
      vec2 w = d2 / ( d2 + ${(NEAR * NEAR).toFixed(1)} ) / ( 1.0 + d2 / ${(SOFT * SOFT).toFixed(1)} );
      // (no shadow map: what is past the case's solid front and top, behind its back or before its glass takes none)
      float deep = dot( corner, viewMatrix[ 2 ].xyz );
      vec4 past = vec4( - dot( corner, ax ), - dot( corner, ay ), deep - ${DEEP.toFixed(1)}, - deep - ${AHEAD.toFixed(1)} );
      float inside = 1.0 - smoothstep( 0.0, 250.0, max( max( past.x, past.y ), max( past.z, past.w ) ) );
      light.direction = normalize( a * w.x * inversesqrt( d2.x ) + b * w.y * inversesqrt( d2.y ) );
      light.color = pointLight.color * ( w.x + w.y ) * inside;
      light.visible = light.color != vec3( 0.0 );
      return;
    }
    vec3 lVector = pointLight.position - geometryPosition;`,
);

/** Makes `l` an elbow with its corner where `l` stands: `west` units along -x, `down` units along -y. */
export function elbow(l: threeTypes.PointLight, west: number, down: number): void {
  l.decay = -west;
  l.distance = down;
}
