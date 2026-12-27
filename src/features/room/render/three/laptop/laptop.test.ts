import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { Box3, CatmullRomCurve3, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { setLowDetail } from '@/core/render/three/detail';
import { Game } from '@/worker/game/game';
import { MM } from '../propUnits';
import { cordPath } from './cord';
import { Laptop } from './laptop';
import { BODY, LID, laptopSpot, lidWindow, onLid } from './plan';
import type * as planTypes from './plan';
import { LaptopScreen } from './screen';

// a canvas whose 2D context takes any call
const ctx = (canvas: object): unknown => {
  const any: unknown = new Proxy(
    () => {
      // takes any call, and answers with itself
    },
    { get: (_, key) => (key === 'canvas' ? canvas : any), apply: () => any, set: () => true },
  );
  return any;
};
const stubCanvas = (): object => {
  const c = { width: 0, height: 0, getContext: () => ctx(c) };
  return c;
};

/** No game yet: every tile says when its page opens. */
const NO_SHOP = { business: null, servers: () => null };

const SPOT: planTypes.LaptopSpot = laptopSpot(-12_146, 6860),
  GROMMET = { x: -14_796, z: 700 };

/** Whether an object is a mesh. */
const isMesh = (o: unknown): o is Mesh => o instanceof Mesh;
const meshes = (l: Laptop): Mesh[] => {
  const all: Mesh[] = [];
  l.root.traverse((o) => {
    if (isMesh(o)) {
      all.push(o);
    }
  });
  return all;
};
const triangles = (l: Laptop): number =>
  meshes(l).reduce((n, { geometry: g }) => n + (g.index ?? g.getAttribute('position')).count / 3, 0);

beforeEach(() => {
  vi.stubGlobal('document', { createElement: stubCanvas });
});
afterEach(() => {
  setLowDetail(false);
  vi.unstubAllGlobals();
});

describe('Laptop', () => {
  it('is five draws and keeps to its triangle budget at each detail', () => {
    const high = new Laptop(SPOT, GROMMET);
    expect(meshes(high)).toHaveLength(5);
    expect(triangles(high)).toBeLessThan(10_000);
    setLowDetail(true);
    expect(triangles(new Laptop(SPOT, GROMMET))).toBeLessThan(6000);
  });

  it('stands on the desk at its real size', () => {
    const l = new Laptop({ ...SPOT, yaw: 0 }, GROMMET),
      box = new Box3();
    l.root.updateMatrixWorld(true);
    // (the shade reaches past the body)
    for (const m of meshes(l).filter((x) => !(x.material instanceof MeshBasicMaterial))) {
      box.expandByObject(m);
    }
    // (its top edge is the lid's, a chamfer's breadth either way)
    const top = (box.max.y + SPOT.deskY) / MM;
    expect(Math.abs(top - onLid(0, LID.foot + LID.h, LID.front)[1])).toBeLessThan(1);
    expect((box.min.x - SPOT.x) / MM).toBeCloseTo(-BODY.w / 2, 0);
  });

  it('draws its picture only when the camera comes and when it goes', () => {
    const l = new Laptop(SPOT, GROMMET),
      { x, y, z, h, yaw, pitch } = lidWindow(SPOT);
    const near = { x, y, z, yaw, pitch, fov: 26, height: h },
      room = { x: -13_610, y: 147, z: 5047, yaw: 0, pitch: 0.09, fov: 30.9, height: 34_000 };
    expect(l.look([room, room], NO_SHOP)).toBe(false);
    expect(l.look([near, room], NO_SHOP)).toBe(true);
    expect(l.look([near, near], NO_SHOP)).toBe(false);
    expect(l.look([room, room], NO_SHOP)).toBe(true);
  });
});

describe('LaptopScreen', () => {
  it('holds a small picture until the home screen is read', () => {
    const s = new LaptopScreen(),
      freed = vi.fn<() => void>();
    s.map?.addEventListener('dispose', freed);
    expect(s.map?.image).toMatchObject({ width: 768, height: 480 });
    s.show('home');
    expect(s.map?.image).toMatchObject({ width: 2304, height: 1440 });
    expect(freed).toHaveBeenCalledOnce();
  });

  it('is drawn again when a figure changes, at the same size', () => {
    const s = new LaptopScreen();
    expect(s.show('home')).toBe(true);
    expect(s.show('home')).toBe(false);
    const freed = vi.fn<() => void>();
    s.map?.addEventListener('dispose', freed);
    expect(s.show('home', { ...NO_SHOP, business: new Game({ seed: 1, startLevel: 5 }).snapshot().business })).toBe(
      true,
    );
    expect(freed).not.toHaveBeenCalled();
  });
});

describe('cordPath', () => {
  it('leaves the plug straight and never bends sharply', () => {
    const line = new CatmullRomCurve3(
        cordPath(SPOT, GROMMET).map((p) => new Vector3(...p)),
        false,
        'centripetal',
      ),
      // (the last part goes down the grommet)
      step = line.getLength() / 200;
    expect(line.getTangentAt(0).x).toBeGreaterThan(0.99);
    for (let i = 1; i < 180; i++) {
      const turn = line.getTangentAt(i / 200).angleTo(line.getTangentAt((i - 1) / 200));
      expect(step / Math.max(turn, 1e-6), `the bend at ${i / 2}%`).toBeGreaterThan(25);
    }
  });

  it('lies on the desk from the plug to the grommet, clear of the body', () => {
    const path = cordPath(SPOT, GROMMET),
      end = path.at(-1);
    for (const [x, y] of path.slice(0, -1)) {
      expect(x).toBeGreaterThan(BODY.w / 2);
      expect(y).toBeGreaterThan(1.7);
    }
    assert.isDefined(end);
    expect(end[1]).toBeLessThan(0);
    const [x, , z] = end,
      { yaw } = SPOT;
    expect(SPOT.x + (x * Math.cos(yaw) + z * Math.sin(yaw)) * MM).toBeCloseTo(GROMMET.x, 3);
    expect(SPOT.z + (z * Math.cos(yaw) - x * Math.sin(yaw)) * MM).toBeCloseTo(GROMMET.z, 3);
  });
});
