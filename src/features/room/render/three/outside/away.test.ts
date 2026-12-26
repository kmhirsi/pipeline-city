import {
  AdditiveBlending,
  CustomBlending,
  MeshBasicMaterial,
  MultiplyBlending,
  NoBlending,
  NormalBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  ZeroFactor,
} from 'three';
import { expect, test } from 'vitest';
import { keepAway } from './away';

test.each([
  ['a plain one', NormalBlending, OneMinusSrcAlphaFactor],
  ['a glow', AdditiveBlending, OneFactor],
] as const)('leaves the alpha behind %s, and blends its colour as three does', (_name, blending, blendDst) => {
  const m = new MeshBasicMaterial({ transparent: true, blending });
  keepAway(m);
  // (a material that two meshes share comes twice)
  keepAway(m);
  expect(m).toMatchObject({ blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst });
  expect(m).toMatchObject({ blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
});

test('leaves a solid material as it is, and refuses a blending it does not know', () => {
  const solid = new MeshBasicMaterial({ blending: NoBlending });
  keepAway(solid);
  expect(solid.blending).toBe(NoBlending);
  expect(() => {
    keepAway(new MeshBasicMaterial({ transparent: true, blending: MultiplyBlending }));
  }).toThrow('no such blending');
});
