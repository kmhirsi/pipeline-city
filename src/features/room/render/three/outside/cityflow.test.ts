import { InstancedMesh, PerspectiveCamera, Scene } from 'three';
import type * as threeTypes from 'three';
import { assert, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOW_EVERY } from './detail';
import { isMesh } from './parts';
import { OutsideView } from './view';

const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer =>
  typeof x === 'object' && x !== null && 'render' in x && 'getContext' in x;

/** Is there anything of `m` to draw? */
const holds = (m: threeTypes.Mesh): boolean =>
  m.geometry.drawRange.count > 0 && !(m instanceof InstancedMesh && m.count === 0);

/** What a render of `scene` draws. */
function shown(scene: threeTypes.Object3D): threeTypes.Mesh[] {
  const out: threeTypes.Mesh[] = [];
  scene.traverseVisible((o) => {
    if (isMesh(o) && o.layers.isEnabled(0) && holds(o)) {
      out.push(o);
    }
  });
  return out;
}

// (a Low city: the flow is the same at every tier, and this one is quick to build)
describe('the picture over the frames', () => {
  let v: OutsideView, room: Scene, cam: PerspectiveCamera, renderer: threeTypes.WebGLRenderer, t: number;
  /** What each render of the city drew, since the last `frame`. */
  let drew: threeTypes.Mesh[][];
  /** May each of those renders draw a shadow map? */
  let maps: boolean[];

  /** A frame of the game; `fast`: the frames come fast; `warps`: a moving eye may see a picture warped then. */
  function frame(fast = false, warps = true): void {
    drew = [];
    maps = [];
    v.frame(12, ++t);
    Object.assign(v, { envDirty: false, warps, pace: { quick: fast, tick: () => false } });
    v.draw(renderer, room, { camera: cam, samples: 4 });
  }
  const warped = (): unknown => v.mesh.material.uniforms.warped.value;

  beforeAll(() => {
    v = new OutsideView([0, 0, 2, 2, 0], { detail: 'low' });
    t = 0;
  }, 180_000);

  // (one city for all the tests: a new camera is an eye it has not seen, so its first frame is drawn whole)
  beforeEach(() => {
    room = new Scene();
    room.add(v.mesh);
    cam = new PerspectiveCamera(50, 1, 0.1, 20_000);
    cam.position.set(0, 0, 3);
    const gl = {
      createQuery: () => ({}),
      beginQuery: vi.fn<() => void>(),
      endQuery: vi.fn<() => void>(),
      getQueryParameter: () => true,
    };
    const stub = {
      domElement: { addEventListener: vi.fn<() => void>(), removeEventListener: vi.fn<() => void>() },
      getDrawingBufferSize: (s: threeTypes.Vector2) => s.set(400, 300),
      getContext: () => gl,
      getRenderTarget: () => null,
      setRenderTarget: vi.fn<() => void>(),
      clear: vi.fn<() => void>(),
      shadowMap: { autoUpdate: true, needsUpdate: false },
      render: (scene: Scene) => {
        if (scene === v.scene) {
          drew.push(shown(scene));
          maps.push(stub.shadowMap.autoUpdate);
        }
      },
    };
    assert(isRenderer(stub));
    renderer = stub;
    frame();
  });

  it('draws a still eye its next picture a share a frame, each mesh in one share', () => {
    const [whole] = drew;
    assert.exists(whole);
    expect(drew).toHaveLength(1);
    const shares: threeTypes.Mesh[] = [];
    // (the first picture stands for its ticks, then the next one takes as many)
    for (let i = 0; i < 2 * LOW_EVERY - 1; i++) {
      frame();
      const seen = drew.flat();
      expect(seen.length).toBeLessThan(whole.length);
      shares.push(...seen);
    }
    expect(shares.length).toBeGreaterThan(5);
    expect(new Set(shares).size).toBe(shares.length);
    expect(warped()).toBe(0);
  });

  // (three binds the target again after a shadow map: a share drawn then is lost, and a ring of the city stands black)
  it('lets the whole picture draw a shadow map, and no share of one', () => {
    expect(maps).toStrictEqual([true]);
    for (let i = 0; i < 2 * LOW_EVERY - 1; i++) {
      frame();
      expect(maps).not.toContain(true);
    }
    expect(renderer.shadowMap.autoUpdate).toBe(true);
  });

  it('draws a moving eye whole while the frames come slowly', () => {
    for (let i = 0; i < 4; i++) {
      cam.position.x += 0.05;
      frame();
      expect(drew).toHaveLength(1);
      expect(warped()).toBe(0);
    }
  });

  it('draws a moving eye whole at any speed while the warp is off', () => {
    for (let i = 0; i < 4; i++) {
      cam.position.x += 0.05;
      frame(true, false);
      expect(drew).toHaveLength(1);
      expect(warped()).toBe(0);
    }
  });

  it('shows a moving eye its last picture from where it is now,while the next one is drawn in shares', () => {
    const whole = drew.flat().length;
    for (let i = 0; i < 2 * LOW_EVERY; i++) {
      cam.position.x += 0.005;
      frame(true);
      expect(drew.flat().length).toBeLessThan(whole);
      expect(warped()).toBe(1);
    }
  });

  it('draws an eye that jumps whole at once, and a second draw of one frame too', () => {
    cam.position.x += 0.005;
    frame(true);
    cam.position.x += 1.5;
    frame(true);
    expect(drew).toHaveLength(1);
    expect(warped()).toBe(0);
    drew = [];
    cam.position.x += 0.1;
    v.draw(renderer, room, { camera: cam, samples: 4 });
    expect(drew).toHaveLength(1);
  });
});
