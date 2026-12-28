// The depth buffer a multisampled target does not need. Its samples have their own depth. three gives the plain texture under them one too, the
// size of the picture, and uses it only to hand the depth on (`resolveDepthBuffer`): a target that hands none on pays for a buffer that
// nothing writes or reads. Read against `WebGLTextures.setupDepthRenderbuffer` of three 0.187.
import type * as threeTypes from 'three';
import { contextOf } from './threeparts';

/** What three keeps for a target: its plain framebuffer and that one's depth buffer. */
interface TargetParts {
  __webglFramebuffer?: WebGLFramebuffer;
  __webglDepthbuffer?: WebGLRenderbuffer;
}

/** Makes `t` on the GPU, without the depth buffer under its samples. A target with no samples, or that hands its depth on, stays whole. */
export function initWithoutSpareDepth(r: threeTypes.WebGLRenderer, t: threeTypes.WebGLRenderTarget): void {
  r.initRenderTarget(t);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types call it unknown
  const parts = r.properties.get(t) as TargetParts,
    { __webglFramebuffer: frame, __webglDepthbuffer: depth } = parts;
  if (t.samples === 0 || t.resolveDepthBuffer || t.depthTexture || !frame || !depth) {
    return;
  }
  // (a phone's card may hold the samples itself, under the plain framebuffer: it draws with this depth)
  if (r.extensions.has('WEBGL_multisampled_render_to_texture')) {
    return;
  }
  const gl = contextOf(r);
  r.state.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null);
  gl.deleteRenderbuffer(depth);
  delete parts.__webglDepthbuffer;
  r.setRenderTarget(r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel());
}
