// How far each point of the city's picture is, kept in the picture's alpha as one over its depth (per m; 0: endlessly far), for the warp of a
// moving eye (`warp.ts`). The depth buffer is not read: a copy of its samples to a texture holds D3D11's driver for up to 400 ms a picture
// (2026-12-26). What is not seen through writes its own (`AWAY`); what is seen through leaves the alpha of what lies behind it (`keepAway`).
import {
  AddEquation,
  AdditiveBlending,
  CustomBlending,
  NormalBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  ZeroFactor,
} from 'three';
import type * as threeTypes from 'three';

/** For the end of a fragment shader: one over the depth of this pixel's point. */
export const AWAY = 'gl_FragColor.a = gl_FragCoord.w;';

/** Has a material that is seen through leave the picture's alpha as it is. Its colour blends as before. */
export function keepAway(m: threeTypes.Material): void {
  if (!m.transparent || m.blending === CustomBlending) {
    return;
  }
  if (m.blending !== NormalBlending && m.blending !== AdditiveBlending) {
    throw new Error(`${m.name}: no such blending in the city's picture`);
  }
  m.blendDst = m.blending === AdditiveBlending ? OneFactor : OneMinusSrcAlphaFactor;
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = SrcAlphaFactor;
  m.blendSrcAlpha = ZeroFactor;
  m.blendDstAlpha = OneFactor;
}
