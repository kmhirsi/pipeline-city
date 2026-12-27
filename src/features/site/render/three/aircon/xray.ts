// A look through the back wall: what stands behind it is drawn as if the wall were clear, in its true place and size, but behind all that is in the room.
import type * as threeTypes from 'three';
import { FRONT_Z } from '@/features/room/render/three/roomplan';

/** How far before the wall its depth lies (a share of the way to the eye), and how much of that is for the order of the parts among themselves. */
const FRONT = 0.02,
  ORDER = 0.012;
/** How deep behind the wall a thing may stand (units). */
const REACH = 14_000;

const DEPTH = `#include <project_vertex>
  {
    vec4 xr = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      xr = instanceMatrix * xr;
    #endif
    float xrZ = (modelMatrix * xr).z, wall = ${FRONT_Z.toFixed(1)};
    if (xrZ > wall && cameraPosition.z < wall) {
      float way = (wall - cameraPosition.z) / (xrZ - cameraPosition.z);
      float back = clamp((xrZ - wall) / ${REACH.toFixed(1)}, 0.0, 1.0);
      vec4 there = projectionMatrix * vec4(0.0, 0.0, mvPosition.z * way * (1.0 - ${FRONT} + ${ORDER} * back), 1.0);
      gl_Position.z = there.z / there.w * gl_Position.w;
    }
  }`;

/** The material's things show through the wall. */
export function throughWall<T extends threeTypes.Material>(m: T): T {
  const key = `${m.customProgramCacheKey()}|through-wall`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', DEPTH);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
