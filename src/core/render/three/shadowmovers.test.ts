// The movers of the shadow cache: an object that is always one (the side panel), and the maps while the budget defers a light's still picture.
import { assert, describe, expect, it } from 'vitest';
import { BoxGeometry, DepthTexture, Group, Mesh, PerspectiveCamera, Scene, SpotLight, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { alwaysMoves } from './shadowcasters';
import { Movers } from './shadowmovers';
import { ShadowCache, catchUp } from './shadows';

const noop = (): void => undefined;
const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer =>
  typeof x === 'object' && x !== null && 'shadowMap' in x;

const box = (): Mesh => {
  const m = new Mesh(new BoxGeometry());
  m.castShadow = true;
  return m;
};

/** A map with a depth texture, as three gives a light on its first draw. */
const mapOf = (): WebGLRenderTarget => new WebGLRenderTarget(4, 4, { depthTexture: new DepthTexture(4, 4) });

const lampOf = (): SpotLight => {
  const l = new SpotLight();
  l.castShadow = true;
  l.shadow.autoUpdate = false;
  l.shadow.needsUpdate = true;
  l.shadow.map = mapOf();
  return l;
};

/** A panel that is always a mover, a caster and two lights; the cache over a renderer that writes down each draw (`whole` scene, `still` picture or `movers`). */
function rig() {
  const scene = new Scene(),
    panel = box(),
    other = box(),
    lights = [lampOf(), lampOf()],
    maps = lights.map((l) => l.shadow.map);
  alwaysMoves(panel);
  scene.add(panel, other, ...lights);
  const log: string[] = [];
  /** The scene's own target, and what is bound: the scene draws there once its maps are drawn. */
  const picture = mapOf(),
    gl: { bound: WebGLRenderTarget | null } = { bound: picture };
  const draw = (ls: { shadow?: threeTypes.LightShadow }[], root: threeTypes.Object3D): void => {
    for (const l of ls) {
      const i = lights.findIndex((x) => Object.is(x, l)),
        over = l.shadow?.map === maps[i] ? 'movers' : 'still';
      log.push(`${root === scene ? 'whole' : over} ${i}`);
      Object.assign(l.shadow ?? {}, { needsUpdate: false });
    }
  };
  const r = {
    shadowMap: { render: draw, autoUpdate: true },
    state: { setScissorTest: noop, buffers: { depth: { setMask: noop } } },
    initRenderTarget: noop,
    // (three leaves the canvas bound after a copy)
    copyTextureToTexture: () => {
      gl.bound = null;
    },
    setRenderTarget: (t: WebGLRenderTarget | null) => {
      gl.bound = t;
    },
    getRenderTarget: () => picture,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    clear: noop,
  };
  assert(isRenderer(r));
  const cache = new ShadowCache(r),
    cam = new PerspectiveCamera();
  /** One frame at `t`: the maps drawn for it, then the scan; a move asks every light to catch up. */
  const frame = (t: number): string[] => {
    log.length = 0;
    r.shadowMap.render(lights, scene, cam);
    scene.updateMatrixWorld(true);
    for (const l of cache.scan(scene, t) ? lights : []) {
      catchUp(l);
    }
    return [...log];
  };
  return { scene, panel, other, lights, cache, frame, picture, gl };
}

/** A rig that has stood still since long: its maps and its still pictures are drawn. */
function still() {
  const x = rig();
  for (const t of [0, 16, 32, 48, 2000, 2016, 2032, 2048]) {
    x.frame(t);
  }
  return x;
}

describe('an object that is always a mover', () => {
  it('stays when the others are forgotten', () => {
    const m = new Movers(),
      panel = box(),
      other = box();
    m.keep([panel]);
    expect(m.join([other], 0)).toStrictEqual([other]);
    expect(m.list).toStrictEqual([panel, other]);
    expect(m.settle(500)).toStrictEqual([]);
    expect(m.settle(1500)).toStrictEqual([other]);
    expect(m.list).toStrictEqual([panel]);
    expect(m.settle(3000)).toStrictEqual([]);
  });
  it('joins with what is under it, and its own move adds none', () => {
    const m = new Movers(),
      panel = box(),
      child = box();
    panel.add(child);
    m.keep([panel]);
    expect(m.join([panel, child], 0)).toStrictEqual([]);
    expect(m.list).toStrictEqual([panel]);
  });
  it('stays while it is out of view in the scene, and goes when it leaves the scene: no still picture held it', () => {
    const m = new Movers(),
      scene = new Scene(),
      panel = box();
    scene.add(panel);
    m.keep([panel]);
    m.keep([]);
    expect(m.settle(5000)).toStrictEqual([]);
    expect(m.list).toStrictEqual([panel]);
    scene.remove(panel);
    expect(m.settle(6000)).toStrictEqual([]);
    expect(m.list).toStrictEqual([]);
  });
  it('hides the movers for a draw, and shows them again', () => {
    const m = new Movers(),
      panel = box();
    m.keep([panel]);
    m.without(() => {
      expect(panel.visible).toBe(false);
    });
    expect(panel.visible).toBe(true);
  });
});

describe('the maps while a panel swings', () => {
  it('draws no map once the still pictures are ready', () => {
    const { frame, cache } = still();
    expect(cache.pending).toBe(false);
    expect(frame(2100)).toStrictEqual([]);
  });
  it("leaves the scene's own target bound when no mover shows, or the frame would go to the canvas and stay black", () => {
    const { panel, scene, frame, picture, gl } = still();
    panel.visible = false;
    frame(2100);
    scene.add(box());
    frame(2116);
    expect(frame(2132)).toStrictEqual(['still 0', 'still 1']);
    expect(gl.bound).toBe(picture);
  });
  it('draws only the panel for every light from its first step', () => {
    const { panel, frame } = still();
    panel.position.x = 3;
    frame(2100);
    expect(frame(2116)).toStrictEqual(['movers 0', 'movers 1']);
  });
  it('draws the movers over the last picture while the next one is made, one light a frame', () => {
    const { panel, other, frame, cache } = still();
    panel.position.x = 3;
    frame(2100);
    other.position.x = 1;
    frame(2116);
    panel.position.x = 5;
    expect(frame(2132)).toStrictEqual(['still 1', 'movers 0', 'movers 1']);
    expect(cache.pending).toBe(true);
    expect(frame(2148)).toStrictEqual(['still 0', 'movers 0', 'movers 1']);
    expect(cache.pending).toBe(false);
  });
  it('draws only the movers for a rotor that turned, and a new picture for a light its owner moved', () => {
    const { scene, lights, frame } = still(),
      rotor = new Group();
    rotor.userData['spin'] = true;
    rotor.add(box());
    scene.add(rotor);
    for (const t of [2100, 2116, 2132, 2148, 4000, 4016, 4032]) {
      frame(t);
    }
    rotor.rotation.z = 1;
    expect(frame(4100)).toStrictEqual([]);
    const [lamp] = lights;
    assert(lamp);
    catchUp(lamp);
    expect(frame(4116)).toStrictEqual(['movers 0']);
    lamp.shadow.needsUpdate = true;
    expect(frame(4132)).toStrictEqual(['still 0', 'movers 0']);
  });
});
