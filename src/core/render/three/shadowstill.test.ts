// The still picture of a point light's map: a cube of its own, and a copy of all six faces.
import { assert, expect, test, vi } from 'vitest';
import { CubeDepthTexture, PointLight, WebGLCubeRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { slimMap } from './shadowslim';
import { StillPictures } from './shadowstill';

const isRenderer = (x: object): x is threeTypes.WebGLRenderer => 'state' in x;

test("copies each face of a point light's map into the same face of its still picture", () => {
  const parts = new Map<unknown, { __webglFramebuffer: string[] }>(),
    names = ['still', 'map'],
    bound: Record<string, unknown> = {},
    copied: string[] = [],
    scene = vi.fn<() => void>();
  const gl = {
    bindVertexArray: vi.fn<() => void>(),
    READ_FRAMEBUFFER: 'read',
    DRAW_FRAMEBUFFER: 'draw',
    blitFramebuffer: () => copied.push(`${String(bound['read'])} > ${String(bound['draw'])}`),
  };
  /** Three makes a target's six framebuffers. */
  const init = (rt: unknown): void => {
    const name = String(names.pop());
    parts.set(rt, { __webglFramebuffer: [0, 1, 2, 3, 4, 5].map((i) => `${name} ${i}`) });
  };
  const r = {
    getContext: () => gl,
    properties: { get: (rt: unknown) => parts.get(rt) },
    state: {
      setScissorTest: vi.fn<() => void>(),
      buffers: { depth: { setMask: vi.fn<() => void>() } },
      bindFramebuffer: (target: string, fb: unknown) => {
        bound[target] = fb;
      },
    },
    initRenderTarget: init,
    setRenderTarget: scene,
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
  };
  assert(isRenderer(r));
  const bulb = new PointLight(),
    map = slimMap(bulb, bulb.shadow),
    pictures = new StillPictures(r);
  init(map);
  const still = pictures.set(bulb, pictures.blank(map)).sheet.rt;
  expect(still).toBeInstanceOf(WebGLCubeRenderTarget);
  expect(still.depthTexture).toBeInstanceOf(CubeDepthTexture);
  expect(still.width).toBe(map.width);
  pictures.copy(map, still);
  expect(copied).toStrictEqual([0, 1, 2, 3, 4, 5].map((i) => `map ${i} > still ${i}`));
  expect(bound).toStrictEqual({ read: null, draw: null });
  expect(scene).toHaveBeenCalledOnce();
  bulb.shadow.map = map;
  expect(pictures.of(bulb)?.sheet.rt).toBe(still);
});
