// The lights' shadow maps with a small colour buffer. three makes each map with a depth texture, which the materials read (`PCFShadowMap`), and
// a colour buffer of four bytes a texel, which nothing reads. A light whose map is not made yet gets one here first, as three makes it, but with
// one byte a texel: three then draws into it as into its own. Read against `WebGLShadowMap.render` of three 0.187.
import {
  CubeDepthTexture,
  DepthFormat,
  DepthTexture,
  LessEqualCompare,
  LinearFilter,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  RedFormat,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
} from 'three';
import type * as threeTypes from 'three';
import { isPoint } from './shadowbounds';
import type * as boundsTypes from './shadowbounds';

const COLOUR = { format: RedFormat, type: UnsignedByteType } as const;
const size = new Vector2();

/** The map three would make for `l`, with the small colour buffer. */
export function slimMap(l: boundsTypes.Light, shadow: threeTypes.LightShadow): WebGLRenderTarget {
  const { x: w, y: h } = size.copy(shadow.mapSize).multiply(shadow.getFrameExtents()),
    cube = isPoint(l),
    map = cube ? new WebGLCubeRenderTarget(w, COLOUR) : new WebGLRenderTarget(w, h, COLOUR),
    depth = cube ? new CubeDepthTexture(w, UnsignedIntType) : new DepthTexture(w, h, UnsignedIntType);
  depth.name = `${l.name}.shadowMap`;
  depth.format = DepthFormat;
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = LinearFilter;
  depth.magFilter = LinearFilter;
  // (three's types take no cube depth on a cube target; three itself puts one there)
  Reflect.set(map, 'depthTexture', depth);
  return map;
}

/** The maps that `r` makes from now on have the small colour buffer. */
export function slimShadows(r: threeTypes.WebGLRenderer): void {
  const sm = r.shadowMap,
    draw = sm.render.bind(sm),
    most = r.capabilities.maxTextureSize;
  // (a map over the card's largest texture is three's to cut down, and one of a depth that counts from the far end is compared the other way)
  const mine = ({ map, mapSize }: threeTypes.LightShadow): boolean =>
    map === null && sm.type === PCFShadowMap && Math.max(mapSize.x, mapSize.y) <= most;
  sm.render = (lights: boundsTypes.Light[], scene, camera) => {
    if (!r.state.buffers.depth.getReversed()) {
      for (const l of lights) {
        const { shadow } = l;
        if (shadow && mine(shadow)) {
          const { camera: cam } = shadow;
          shadow.map = slimMap(l, shadow);
          if (cam instanceof PerspectiveCamera || cam instanceof OrthographicCamera) {
            cam.updateProjectionMatrix();
          }
        }
      }
    }
    draw(lights, scene, camera);
  };
}
