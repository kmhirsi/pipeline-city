// How dark it is in and round a rack (docs/render/rack.md "Its shade"): the room's light bake has no map for a thing that moves, so a rack's own materials
// know their place in it. Less of the room's light comes under the desk, between the posts, along the slides and down at the floor; a plain sheet has a faint mill grain.
import { Matrix4, Vector4 } from 'three';
import type * as threeTypes from 'three';
import { gridLit } from '@/core/render/three/lightgrid';
import { IN, RACK_BARS, lampLit } from '@/features/room/render/three/backwall/lamplit';
import type * as lamplitTypes from '@/features/room/render/three/backwall/lamplit';
import { DESK_D } from '@/features/room/render/three/roomplan';
import { looks } from './kit';
import type * as kitTypes from './kit';
import { BARS, RACK, mm } from './plan';
import type * as planTypes from './plan';

/** What the shade of one rack reads: the way from the room to its frame, and its measures (units): half its width at a server's side, its posts' face, how far the desk's front edge is before its rear, one over a hand's width. */
export interface Shade {
  into: { value: threeTypes.Matrix4 };
  size: { value: threeTypes.Vector4 };
  /** Where the back wall's lamp comes in at its rear. */
  lamp: lamplitTypes.LampIn;
  /** Which rack's it is: its materials share only among themselves (`sharing.ts`). */
  id: number;
}
let shades = 0;
export const shadeOf = ({ rail }: Pick<planTypes.RackPlan, 'rail'>): Shade => ({
  into: { value: new Matrix4() },
  size: { value: new Vector4(mm(RACK.w / 2 - 14), mm(rail), 0, 1 / mm(100)) },
  lamp: { value: new Vector4(0, 0, 0, -1) },
  id: ++shades,
});

/** The rack stands here now. `free`: a full rack, with its light bars and no desk over it; a half one at a wall has neither (0). The wall's lamp lights the rear of one that has its rear to the back wall, and no other. */
export function setShade({ into, size, lamp }: Shade, root: threeTypes.Object3D, free: boolean): void {
  into.value.copy(root.matrixWorld).invert();
  size.value.z = free ? -1e6 : Math.max(0, DESK_D - root.matrixWorld.elements[14]);
  // (the rack's own z runs from its rear to its front)
  const e = into.value.elements;
  if (free && e[10] < -0.9) {
    lamp.value.set(-e[2] / IN, -e[6] / IN, -e[10] / IN, 1 - e[14] / IN);
  } else {
    lamp.value.set(0, 0, 0, -1);
  }
}

const HEAD = /* glsl */ `#include <common>
#define BAR_X ${mm(BARS.x).toFixed(1)}
#define BAR_Z ${mm(BARS.lift).toFixed(1)}
uniform mat4 uRackInto;
uniform vec4 uRackSize;
uniform vec3 uRackBars;
float rackHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float rackNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rackHash( i ), rackHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( rackHash( i + vec2( 0.0, 1.0 ) ), rackHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
float rackOpen( vec3 at, vec3 n ) {
  float k = uRackSize.w, front = max( n.z, 0.0 ), side = smoothstep( 0.6, 0.9, abs( n.x ) );
  // under the desk: all but a front has the desk's underside, the wall and the bed over it
  float under = smoothstep( 0.0, 3.2, ( uRackSize.z - at.z ) * k );
  float open = 1.0 - under * mix( 0.62, 0.12, front );
  // a server's side lies behind the posts and the slides
  float inner = side * ( 1.0 - step( uRackSize.x, abs( at.x ) ) );
  float post = min( at.z, uRackSize.y - at.z ) * k;
  open *= 1.0 - inner * ( 0.3 + 0.45 * exp( -max( post - 0.3, 0.0 ) * 2.6 ) );
  // near the floor
  open *= 1.0 - 0.35 * ( 1.0 - front ) * exp( -max( at.y, 0.0 ) * k * 1.1 );
  // the grain of a rolled sheet, along its length
  vec2 sheet = mix( at.xz, at.zy, side ) * k;
  return open * ( 1.0 + ( 1.0 - front ) * ( 0.16 * rackNoise( sheet * vec2( 1.3, 2.6 ) ) + 0.08 * rackNoise( sheet * vec2( 2.0, 14.0 ) ) - 0.12 ) );
}`;
const APPLY = /* glsl */ `#include <aomap_fragment>
{
  mat3 rackBack = transpose( mat3( viewMatrix ) );
  vec3 rackAt = ( uRackInto * vec4( cameraPosition + rackBack * geometryPosition, 1.0 ) ).xyz;
  float rackK = rackOpen( rackAt, normalize( mat3( uRackInto ) * ( rackBack * geometryNormal ) ) );
  reflectedLight.indirectDiffuse *= rackK;
  reflectedLight.indirectSpecular *= rackK * rackK;
  reflectedLight.directDiffuse *= mix( 1.0, rackK, 0.35 );
  // the light bars beside the front posts: each a line as tall as the rack, so its light falls off by the distance alone; the posts keep it off what is behind them
  float barsIn = smoothstep( uRackSize.y - 400.0, uRackSize.y, rackAt.z ) * step( 0.001, uRackBars.r );
  if ( uRackSize.z < 0.0 && barsIn > 0.0 ) {
    for ( int i = 0; i < 2; i ++ ) {
      vec3 barTo = vec3( ( i == 0 ? - BAR_X : BAR_X ) - rackAt.x, 0.0, max( uRackSize.y + BAR_Z - rackAt.z, 300.0 ) );
      float barD = length( barTo );
      IncidentLight bar;
      bar.direction = normalize( mat3( viewMatrix ) * ( transpose( mat3( uRackInto ) ) * barTo ) );
      bar.color = uRackBars * barsIn / max( barD, 1200.0 );
      bar.visible = true;
      RE_Direct( bar, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
}`;

/** Patches a rack's material: the two lamps' light and the room's on it (`gridLit`), and its shade. */
export function shaded<T extends threeTypes.MeshStandardMaterial>(m: T, { into, size, lamp, id }: Shade): T {
  gridLit(lampLit(m, lamp));
  m.userData['rackShade'] = id;
  const prev = m.onBeforeCompile.bind(m),
    key = `${m.customProgramCacheKey()}|rack-shade`;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms['uRackInto'] = into;
    sh.uniforms['uRackSize'] = size;
    sh.uniforms['uRackBars'] = RACK_BARS.light;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', HEAD)
      .replace('#include <aomap_fragment>', APPLY);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** The rack's own materials, with its shade. */
export function shadedLooks(shade: Shade): kitTypes.Looks {
  const L = looks();
  for (const m of Object.values(L)) {
    shaded(m, shade);
  }
  return L;
}
