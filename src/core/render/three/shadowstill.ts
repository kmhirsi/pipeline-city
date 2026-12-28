// The still depth pictures of the lights' shadow maps, for the shadow cache (shadows.ts): made, copied into a map, dropped.
import {
  CubeDepthTexture,
  DepthFormat,
  DepthTexture,
  RedFormat,
  UnsignedByteType,
  UnsignedIntType,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
} from 'three';
import type * as threeTypes from 'three';
import type { Light } from './shadowbounds';
import { contextOf } from './threeparts';

interface Still {
  rt: WebGLRenderTarget;
  /** The still casters it holds (`ShadowCache`'s count); -1: out of date. */
  epoch: number;
}

const sameSize = (a: threeTypes.RenderTarget, b: threeTypes.RenderTarget): boolean =>
  a.width === b.width && a.height === b.height;

function free(rt: WebGLRenderTarget): void {
  rt.depthTexture?.dispose();
  rt.dispose();
}

/** A point light's map: a cube of six depth faces. */
const isCube = (rt: threeTypes.RenderTarget): boolean =>
  'isWebGLCubeRenderTarget' in rt && rt.isWebGLCubeRenderTarget === true;

/** A target that takes the depth of `map`. (Only the depth is copied: the colour buffer is the smallest that makes the target whole.) */
function pictureFor(map: threeTypes.RenderTarget): WebGLRenderTarget {
  const colour = { format: RedFormat, type: UnsignedByteType } as const,
    cube = isCube(map),
    depth = cube
      ? new CubeDepthTexture(map.width, UnsignedIntType)
      : new DepthTexture(map.width, map.height, UnsignedIntType),
    rt = cube ? new WebGLCubeRenderTarget(map.width, colour) : new WebGLRenderTarget(map.width, map.height, colour);
  depth.format = DepthFormat;
  // (three's types take no cube depth on a cube target; three itself puts one there)
  Reflect.set(rt, 'depthTexture', depth);
  return rt;
}

/** The framebuffers three keeps for a cube target, one a face. */
function facesOf(r: threeTypes.WebGLRenderer, rt: threeTypes.RenderTarget): readonly WebGLFramebuffer[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types call it unknown
  const { __webglFramebuffer: faces } = r.properties.get(rt) as { __webglFramebuffer?: readonly WebGLFramebuffer[] };
  if (faces?.length !== 6) {
    throw new Error('a cube shadow map to copy has no framebuffers');
  }
  return faces;
}

export class StillPictures {
  private readonly pictures = new Map<Light, Still>();

  constructor(private readonly r: threeTypes.WebGLRenderer) {}

  /** `l`'s still picture, if it is of `epoch` and its map's size. */
  current(l: Light, map: threeTypes.RenderTarget, epoch: number): WebGLRenderTarget | undefined {
    const s = this.pictures.get(l);
    return s?.epoch === epoch && sameSize(s.rt, map) ? s.rt : undefined;
  }

  /**
   * `l`'s last still picture, of whatever epoch, if it is its map's size and not out of date (`expire`). A caster that has joined the movers since
   * stands in it where it stood then.
   */
  last(l: Light, map: threeTypes.RenderTarget): WebGLRenderTarget | undefined {
    const s = this.pictures.get(l);
    return s && s.epoch !== -1 && sameSize(s.rt, map) ? s.rt : undefined;
  }

  /** Every still picture is out of date. */
  expireAll(): void {
    for (const s of this.pictures.values()) {
      s.epoch = -1;
    }
  }

  /** `l`'s still picture, made or resized to its map, marked as of `epoch`. */
  at(l: Light, map: threeTypes.RenderTarget, epoch: number): WebGLRenderTarget {
    let s = this.pictures.get(l);
    if (!s || !sameSize(s.rt, map)) {
      if (s) {
        free(s.rt);
      }
      s = { rt: pictureFor(map), epoch: -1 };
      this.r.initRenderTarget(s.rt);
      this.pictures.set(l, s);
    }
    s.epoch = epoch;
    return s.rt;
  }

  /**
   * Copies the depth of `from` into `to`. three leaves the canvas bound after the copy, and the shadow pass runs inside the scene's render: the
   * scene's own target is bound again, or the scene draws on the canvas and its target stays black for that frame.
   */
  copy(from: threeTypes.RenderTarget, to: threeTypes.RenderTarget): void {
    const { r } = this,
      source = from.depthTexture,
      target = to.depthTexture;
    if (!source || !target) {
      throw new Error('a shadow map to copy has no depth texture');
    }
    r.state.setScissorTest(false);
    r.state.buffers.depth.setMask(true);
    if (isCube(to)) {
      this.copyFaces(from, to);
    } else {
      r.copyTextureToTexture(source, target);
    }
    r.setRenderTarget(r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel());
  }

  /** The six faces' depth, one after the other: `copyTextureToTexture` knows flat pictures only. */
  private copyFaces(from: threeTypes.RenderTarget, to: threeTypes.RenderTarget): void {
    const { r } = this,
      gl = contextOf(r),
      into = facesOf(r, to),
      { width: w, height: h } = to;
    for (const [i, face] of facesOf(r, from).entries()) {
      r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, face);
      r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into[i] ?? null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    }
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }

  /** `l`'s still picture is out of date. */
  expire(l: Light): void {
    const s = this.pictures.get(l);
    if (s) {
      s.epoch = -1;
    }
  }

  drop(l: Light): void {
    const s = this.pictures.get(l);
    if (s) {
      free(s.rt);
      this.pictures.delete(l);
    }
  }

  clear(): void {
    for (const s of this.pictures.values()) {
      free(s.rt);
    }
    this.pictures.clear();
  }
}
