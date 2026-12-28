// The lights' shading, the same sums for less (docs/render/three.md "Lights and shadows by tier"). three works out every light in full in every
// pixel, also where the answer is 0. The patches here leave out work only where its answer is 0 or is known already.
// Import this before reading `ShaderChunk.lights_fragment_begin`.
import { ShaderChunk } from 'three';
// oxlint-disable-next-line import/no-unassigned-import -- the import adds `roomShade`, which the loop calls, to three's light chunk
import './roomshade';
// oxlint-disable-next-line import/no-unassigned-import -- the light of the PCs at the walls, in the same chunks
import './pclight';

type Chunk = 'lights_fragment_begin' | 'lights_physical_pars_fragment' | 'shadowmap_pars_fragment';

/** Patches a chunk of three's; a new three with other words in it throws here, at load. */
function patch(name: Chunk, from: string | RegExp, to: string | ((...m: string[]) => string)): void {
  const was = ShaderChunk[name],
    now = typeof to === 'string' ? was.replaceAll(from, to) : was.replaceAll(from, to);
  if (now === was) {
    throw new Error(`light loop: three's ${name} has no ${String(from)}`);
  }
  ShaderChunk[name] = now;
}

// 1. The point, spot and sun lights. A light that does not reach a pixel (outside a spot's cone, past a lamp's range, the window's stand-in on a
// baked mesh) has a colour of 0 and `visible` false. A light behind the surface adds nothing, as each term holds the cosine. Both skip the shadow
// lookup and the shading; so does the shading where the shadow is whole. (three's toon steps light a surface from behind: it is left as it was.)
patch(
  'lights_fragment_begin',
  /(?<shadow>#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX(?:(?!RE_Direct)[\s\S])*?#endif)?\s+(?<call>RE_Direct\( directLight,[^;]+;)/gu,
  (_all, shadow, call) => `#ifndef TOON
    directLight.visible = directLight.visible && max( dot( geometryNormal, directLight.direction ), dot( geometryClearcoatNormal, directLight.direction ) ) > 0.0;
    #endif
    if ( directLight.visible ) {
      ${shadow ?? ''}
      if ( directLight.color != vec3( 0.0 ) ) { ${call ?? ''} }
    }`,
);

// A light with no shadow map takes the shade of the desk's top and the back wall (`roomshade.ts`). A point light with no fall-off as its distance
// squared (the case's own two, the studio's) stands clear of both and keeps all its light.
patch(
  'lights_fragment_begin',
  /(?<shadow>#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_(?<kind>POINT|SPOT)_LIGHT_SHADOWS \)(?:(?!#endif)[\s\S])*)#endif/gu,
  (_all, shadow, kind) => {
    const light = kind === 'POINT' ? 'pointLight' : 'spotLight',
      when = kind === 'POINT' ? ' && pointLight.decay > 0.0' : '';
    return `${shadow ?? ''}#else
      if ( receiveShadow${when} ) directLight.color *= roomShade( geometryPosition, ${light}.position - geometryPosition );
      #endif`;
  },
);

// The desk's strip while its area light is capped, on what has no light map (the map holds it for the rest).
ShaderChunk.lights_fragment_begin += /* glsl */ `
#if defined( RE_Direct ) && ! defined( USE_LIGHTMAP )
  #ifdef STANDARD
    reflectedLight.directDiffuse += material.diffuseContribution * deskStrip( geometryPosition, geometryNormal );
  #else
    reflectedLight.directDiffuse += material.diffuseColor * deskStrip( geometryPosition, geometryNormal );
  #endif
#endif
`;

// 2. The shadow lookups name their level of detail (a shadow map has one). A plain `texture` works its level out from the pixels beside it, so
// the D3D compiler may not put it behind an `if`: it read all the maps in every pixel, lit or not.
patch(
  'shadowmap_pars_fragment',
  /texture\( shadowMap, (?<at>vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \)) \)/gu,
  'textureLod( shadowMap, $<at>, 0.0 )',
);
patch(
  'shadowmap_pars_fragment',
  'texture( shadowMap, vec4( direction, dp ) )',
  'textureGrad( shadowMap, vec4( direction, dp ), vec3( 0.0 ), vec3( 0.0 ) )',
);

// 3. The area lights as a plain loop. three writes a light's shading out once per light (`#pragma unroll_loop`), as an array of samplers takes
// only a constant index. An area light has no sampler of its own, and its shading (LTC) is long: with the room's 12, ANGLE's D3D compiler took
// about 1 s on each lit program, and that was most of the load's link (`docs/render/load.md`). The same sums in a loop take a third of that.
// What is the same for every light (the surface's frame, the two tables' texels, the Fresnel term) is worked out once, before the loop, and a
// lamp that is out is skipped.
patch(
  'lights_fragment_begin',
  /#pragma unroll_loop_start(?<head>\s+for \( int i = 0; i < NUM_RECT_AREA_LIGHTS; i \+\+ \) \{\s+rectAreaLight = rectAreaLights\[ i \];)\s+(?<call>RE_Direct_RectArea\([^;]+;)\s+\}\s+#pragma unroll_loop_end/gu,
  (_all, head, call) => `#ifdef AREA_SURFACE
    AREA_SURFACE( geometryNormal, geometryViewDir, geometryClearcoatNormal, material );
  #endif
  ${head ?? ''}
    if ( rectAreaLight.color != vec3( 0.0 ) ) { ${call ?? ''} }
  }`,
);

// The area light's own part. `areaIn` is the surface's frame (T1, T2, N of three's `LTC_Evaluate`); the lamp's middle and its two half sides go
// into it once, for the diffuse and the specular sums alike. The test for a surface behind the lamp is three's own, with the lamp's normal
// written as the cross of its half sides.
const AREA_PARS = /* glsl */ `
  mat3 areaIn;
  vec4 areaLtc;
  vec3 areaFresnel;
  #ifdef USE_CLEARCOAT
    mat3 areaCoatIn;
    vec4 areaCoatLtc;
    vec3 areaCoatFresnel;
  #endif

  mat3 areaFrame( const in vec3 N, const in vec3 V ) {
    vec3 T1 = normalize( V - N * dot( V, N ) );
    return transpose( mat3( T1, - cross( N, T1 ), N ) );
  }

  void areaSurface( const in vec3 normal, const in vec3 viewDir, const in vec3 coatNormal, const in PhysicalMaterial material ) {
    vec2 uv = LTC_Uv( normal, viewDir, material.roughness );
    vec4 t2 = texture2D( ltc_2, uv );
    areaLtc = texture2D( ltc_1, uv );
    areaIn = areaFrame( normal, viewDir );
    // LTC Fresnel Approximation by Stephen Hill
    // http://blog.selfshadow.com/publications/s2016-advances/s2016_ltc_fresnel.pdf
    areaFresnel = material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y;
    #ifdef USE_CLEARCOAT
      uv = LTC_Uv( coatNormal, viewDir, material.clearcoatRoughness );
      t2 = texture2D( ltc_2, uv );
      areaCoatLtc = texture2D( ltc_1, uv );
      areaCoatIn = areaFrame( coatNormal, viewDir );
      areaCoatFresnel = material.clearcoatF0 * t2.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2.y;
    #endif
  }
  #define AREA_SURFACE areaSurface

  // the rectangle's clipped form factor, its corners in the lobe's frame
  float areaForm( vec3 a, vec3 b, vec3 c, vec3 d ) {
    a = normalize( a );
    b = normalize( b );
    c = normalize( c );
    d = normalize( d );
    return LTC_ClippedSphereFormFactor( LTC_EdgeVectorFormFactor( a, b ) + LTC_EdgeVectorFormFactor( b, c ) + LTC_EdgeVectorFormFactor( c, d ) + LTC_EdgeVectorFormFactor( d, a ) );
  }

  vec3 areaLobe( const in vec4 t, const in vec3 v ) {
    return vec3( t.x * v.x + t.z * v.z, v.y, t.y * v.x + t.w * v.z );
  }

  float areaGloss( const in vec4 t, const in vec3 at, const in vec3 w, const in vec3 h ) {
    vec3 c = areaLobe( t, at ), a = areaLobe( t, w ), b = areaLobe( t, h );
    return areaForm( c + a - b, c - a - b, c - a + b, c + a + b );
  }

  void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    vec3 at = rectAreaLight.position - geometryPosition;
    if ( dot( cross( rectAreaLight.halfWidth, rectAreaLight.halfHeight ), at ) < 0.0 ) return;
    vec3 c = areaIn * at, w = areaIn * rectAreaLight.halfWidth, h = areaIn * rectAreaLight.halfHeight;
    reflectedLight.directSpecular += rectAreaLight.color * areaFresnel * areaGloss( areaLtc, c, w, h );
    reflectedLight.directDiffuse += rectAreaLight.color * material.diffuseContribution * areaForm( c + w - h, c - w - h, c - w + h, c + w + h );
    #ifdef USE_CLEARCOAT
      clearcoatSpecularDirect += rectAreaLight.color * areaCoatFresnel * areaGloss( areaCoatLtc, areaCoatIn * at, areaCoatIn * rectAreaLight.halfWidth, areaCoatIn * rectAreaLight.halfHeight );
    #endif
  }
`;
patch(
  'lights_physical_pars_fragment',
  /(?<=#if NUM_RECT_AREA_LIGHTS > 0\s+)void RE_Direct_RectArea_Physical[\s\S]+?\n\t\}\n(?=\s*#endif\s+void RE_Direct_Physical)/gu,
  AREA_PARS,
);
