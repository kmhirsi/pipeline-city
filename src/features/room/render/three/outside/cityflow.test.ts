import { InstancedMesh, PerspectiveCamera, Scene } from 'three';
import type * as threeTypes from 'three';
import { assert, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRIPS } from './citystill';
import { LIVE } from './livelayer';
import { isMesh } from './parts';
import { OutsideView } from './view';
import { RAPID_EVERY } from './viewstate';

const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer =>
  typeof x === 'object' && x !== null && 'render' in x && 'getContext' in x;

/** Is there anything of `m` to draw? */
const holds = (m: threeTypes.Mesh): boolean =>
  m.geometry.drawRange.count > 0 && !(m instanceof InstancedMesh && m.count === 0);

/** One render of the city: its meshes, the layers of its camera, and may it draw a shadow map? */
interface Drew {
  meshes: threeTypes.Mesh[];
  live: boolean;
  maps: boolean;
}

/** What a render of `scene` by `cam` draws. */
function shown(scene: threeTypes.Object3D, cam: threeTypes.Camera): threeTypes.Mesh[] {
  const out: threeTypes.Mesh[] = [];
  scene.traverseVisible((o) => {
    if (isMesh(o) && o.layers.test(cam.layers) && holds(o)) {
      out.push(o);
    }
  });
  return out;
}

/** A renderer that notes each render of `v`'s city in `drew`. */
function noting(v: OutsideView, drew: () => Drew[]): threeTypes.WebGLRenderer {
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
    initRenderTarget: vi.fn<() => void>(),
    properties: { get: () => ({}) },
    clear: vi.fn<() => void>(),
    shadowMap: { autoUpdate: true, needsUpdate: false },
    render: (scene: Scene, cam: threeTypes.Camera) => {
      if (scene === v.scene) {
        drew().push({
          meshes: shown(scene, cam),
          live: cam.layers.isEnabled(LIVE),
          maps: stub.shadowMap.autoUpdate,
        });
      }
    },
  };
  assert(isRenderer(stub));
  return stub;
}

/** A new eye at the window. */
function eyeAt(): PerspectiveCamera {
  const cam = new PerspectiveCamera(50, 1, 0.1, 20_000);
  cam.position.set(0, 0, 3);
  return cam;
}

// (a Low city, drawn as High's: the flow is the same for any city, and this one is quick to build)
describe('the picture over the frames', () => {
  let v: OutsideView, room: Scene, cam: PerspectiveCamera, renderer: threeTypes.WebGLRenderer, t: number;
  /** What each render of the city drew, since the last `frame`. */
  let drew: Drew[];
  const meshes = (): threeTypes.Mesh[] => drew.flatMap((d) => d.meshes);

  /** A frame of the game; `fast`: a moving eye may take a picture some frames old; `warps`: it may see it warped then. */
  function frame(fast = false, warps = true): void {
    drew = [];
    v.frame(12, ++t);
    Object.assign(v, { envDirty: false, warps, pace: { quick: fast, rapid: true, tick: vi.fn<() => void>() } });
    v.draw(renderer, room, { camera: cam, samples: 4 });
  }
  const warped = (): unknown => v.mesh.material.uniforms.warped.value;

  beforeAll(() => {
    v = new OutsideView([0, 0, 2, 2, 0], { detail: 'low' });
    Object.assign(v, { split: false, pace: { quick: false, rapid: true, tick: vi.fn<() => void>() } });
    t = 0;
  }, 180_000);

  // (one city for all the tests: a new camera is an eye it has not seen, so its first frame is drawn whole)
  beforeEach(() => {
    room = new Scene();
    room.add(v.mesh);
    cam = eyeAt();
    renderer = noting(v, () => drew);
    frame();
  });

  it('draws a still eye its next picture a share a frame, each mesh in one share', () => {
    const whole = meshes();
    expect(drew).toHaveLength(1);
    const shares: threeTypes.Mesh[] = [];
    // (the first picture stands for its ticks, then the next one takes as many)
    for (let i = 0; i < 2 * RAPID_EVERY - 1; i++) {
      frame();
      const seen = meshes();
      expect(seen.length).toBeLessThan(whole.length);
      shares.push(...seen);
    }
    expect(shares.length).toBeGreaterThan(5);
    expect(new Set(shares).size).toBe(shares.length);
    expect(warped()).toBe(0);
  });

  // (three binds the target again after a shadow map: a share drawn then is lost, and a ring of the city stands black)
  it('lets the whole picture draw a shadow map, and no share of one', () => {
    expect(drew.map((d) => d.maps)).toStrictEqual([true]);
    for (let i = 0; i < 2 * RAPID_EVERY - 1; i++) {
      frame();
      expect(drew.map((d) => d.maps)).not.toContain(true);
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

  it('shows a moving eye its last picture from where it is now, while the next one is drawn in shares', () => {
    const whole = meshes().length;
    for (let i = 0; i < 2 * RAPID_EVERY; i++) {
      cam.position.x += 0.005;
      frame(true);
      expect(meshes().length).toBeLessThan(whole);
      expect(warped()).toBe(1);
    }
  });

  it('draws an eye that jumps whole at once, and a second draw of one frame too', () => {
    cam.position.x += 0.005;
    frame(true);
    // (a turn: the last picture has nothing of what comes in at the side)
    cam.rotation.y += 0.4;
    frame(true);
    expect(drew).toHaveLength(1);
    expect(warped()).toBe(0);
    drew = [];
    cam.position.x += 0.1;
    v.draw(renderer, room, { camera: cam, samples: 4 });
    expect(drew).toHaveLength(1);
  });
});

describe('the two layers of the city at Low and Medium (citystill.ts)', () => {
  let v: OutsideView, room: Scene, cam: PerspectiveCamera, renderer: threeTypes.WebGLRenderer, t: number;
  let drew: Drew[];
  /** The renders of what stands still, and of what moves. */
  const still = (): Drew[] => drew.filter((d) => !d.live);
  const live = (): Drew[] => drew.filter((d) => d.live);

  function frame(hour = 12): void {
    drew = [];
    v.frame(hour, (t += 1 / 60));
    Object.assign(v, { envDirty: false });
    v.draw(renderer, room, { camera: cam, samples: 4 });
  }
  /** The frames until one draws nothing of what stands still, at most `most`. */
  function settle(hour: number, most: number): number {
    for (let n = 0; n < most; n++) {
      frame(hour);
      if (still().length === 0) {
        return n;
      }
    }
    return most;
  }

  beforeAll(() => {
    v = new OutsideView([0, 0, 2, 2, 0], { detail: 'low' });
    v.setShadows(0);
    t = 0;
  }, 180_000);

  beforeEach(() => {
    room = new Scene();
    room.add(v.mesh);
    cam = eyeAt();
    renderer = noting(v, () => drew);
    frame();
  });

  it('draws the city whole for an eye it has not seen, then only what moves, on every frame', () => {
    expect(still()).toHaveLength(1);
    expect(live()).toHaveLength(1);
    const town = new Set(still().flatMap((d) => d.meshes)).size;
    for (let i = 0; i < 5; i++) {
      frame();
      expect(still()).toHaveLength(0);
      expect(live()).toHaveLength(1);
      expect(live().flatMap((d) => d.meshes).length).toBeLessThan(town);
    }
  });

  it('draws the city whole on each frame of an eye that moves', () => {
    for (let i = 0; i < 3; i++) {
      cam.position.x += 0.05;
      frame();
      expect(still()).toHaveLength(1);
      expect(live()).toHaveLength(1);
    }
  });

  it('takes a step of the hour a strip a frame, and the traffic goes on meanwhile', () => {
    for (let i = 0; i < STRIPS; i++) {
      frame(12 + 1 / 60);
      expect(still()).toHaveLength(1);
      expect(live()).toHaveLength(1);
    }
    frame(12 + 1 / 60);
    expect(still()).toHaveLength(0);
  });

  it('takes a new hour whole at once', () => {
    frame(15);
    expect(still()).toHaveLength(1);
    frame(15);
    expect(still()).toHaveLength(0);
  });

  it('refreshes the still picture once the sun has a new map', () => {
    v.setShadows(2);
    // (this renderer makes no map, so each one is drawn in one frame: the shares are `sunshares.test.ts`'s)
    expect(settle(12, 60)).toBe(1 + STRIPS);
    v.setShadows(0);
  });
});
