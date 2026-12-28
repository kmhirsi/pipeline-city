/* oxlint-disable import/max-dependencies -- the test joins the rack, its lists and its place */
// The first server rack (docs/render/rack.md): its place, its units, what a lid that comes off builds, its cost from afar. No WebGL.
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { Box3, Color, InstancedMesh, Light, PerspectiveCamera, Vector3 } from 'three';
import type * as three from 'three';
import { booted } from '@/app/boot';
import { must } from '@/core/render/must';
import { isInstancedMesh, isMesh } from '@/core/render/three/nodes';
import { frameTook } from '@/core/render/three/spare';
import { RACK_SPOT } from '@/features/room/render/three/roomplan';
import { quietCanvas } from '../testutil';
import { CHASSIS, EARS, HOLE, HOLES, RACKS, SERVER, SERVERS_AT, UNIT, mm, rackHeight } from './plan';
import { FULL_GEAR, GEAR_UNITS } from './gearlist';
import { shutPose } from './poses';
import { Rack } from './rack';
import { runningState } from './state';

quietCanvas();

/** A camera at the room view's distance from the rack, or just before it. */
const camAt = (z: number): PerspectiveCamera => {
  const cam = new PerspectiveCamera(40, 16 / 9, 10, 1e6);
  cam.position.set(0, mm(240), z);
  return cam;
};

/** One short server and no gear: what is built in it alone is built once. */
const SMALL_GEAR = [{ unit: 1, kind: 'server', chassis: CHASSIS.short }] as const;

// (a rack and an open server take seconds to build here: the tests share one, put back in order after each)
const r = new Rack(),
  full = new Rack(RACKS.full, FULL_GEAR),
  small = new Rack(RACKS.half, SMALL_GEAR),
  insideAtFirst = r.servers.map((s) => s.inside),
  body = must(r.root.children[0], 'the frame and the servers'),
  lower = must(r.servers[0], 'the lower server'),
  upper = must(r.servers[1], 'the upper server');

const boxOf = (o: three.Object3D): Box3 => new Box3().setFromObject(o);
const vertices = (m: three.Mesh): number =>
  (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) * (isInstancedMesh(m) ? m.count : 1);
/** What the camera draws of the rack: how many meshes, and their vertices. */
const drawn = (rack: { root: three.Object3D } = r) => {
  const all: three.Mesh[] = [];
  rack.root.traverseVisible((o) => {
    if (isMesh(o) && o.layers.isEnabled(0)) {
      all.push(o);
    }
  });
  return { draws: all.length, vertices: all.reduce((n, m) => n + vertices(m), 0) };
};

r.see(camAt(60_000), 1080);
full.see(camAt(65_000), 1080);

const shutFar = drawn(),
  fullFar = drawn(full);
r.pull(1, 1, true);
r.pull(1, 0);
r.see(camAt(60_000), 1080);
const openedFar = drawn();
afterEach(() => {
  r.pull(1, 0);
  r.see(camAt(mm(520)), 1080);
});
afterAll(() => {
  r.dispose();
  full.dispose();
  small.dispose();
});

describe('the rack in its place', () => {
  it('fits RACK_SPOT, all but the leads that go to the wall', () => {
    const size = boxOf(body).getSize(new Vector3());
    expect(size.x).toBeLessThanOrEqual(RACK_SPOT.w);
    // (behind it, the cable arms in the room to the wall)
    expect(size.z).toBeLessThanOrEqual(RACK_SPOT.z1 - RACK_SPOT.z0 + mm(80));
    expect(size.y).toBeLessThanOrEqual(RACK_SPOT.h);
    expect(size.y).toBeCloseTo(mm(rackHeight(RACKS.half.units)), 0);
  });

  it('stands on the floor, its cable arms no more than 80 mm behind its back', () => {
    const box = boxOf(body);
    expect(box.min.y).toBeCloseTo(0, 0);
    expect(box.min.z).toBeGreaterThanOrEqual(-mm(80));
  });

  it('has the 19 inch standard: three holes a unit, 465 mm across, plates of 482.6 mm', () => {
    expect(UNIT).toBe(44.45);
    expect(HOLES).toHaveLength(3);
    expect(2 * HOLE.x).toBeCloseTo(465.1, 1);
    expect(EARS.w).toBe(482.6);
    // (a hole's pitch over the join of two units is a third step of the same rhythm)
    expect(UNIT - HOLES[2] + HOLES[0]).toBeCloseTo(12.7, 5);
  });

  it('holds two servers, 2 units each, that do not meet', () => {
    expect(r.servers).toHaveLength(2);
    expect(boxOf(lower.root).max.y).toBeLessThan(boxOf(upper.root).min.y);
    expect(SERVERS_AT).toStrictEqual([4, 6]);
    expect(SERVER.h).toBeLessThan(2 * UNIT);
  });

  it('brings no light', () => {
    r.pull(1, 1, true);
    const all: three.Object3D[] = [];
    r.root.traverse((o) => all.push(o));
    expect(all.filter((o) => o instanceof Light)).toHaveLength(0);
  });
});

describe('a server on its rails', () => {
  it('comes out as far as its chassis says, its slide half the way, and goes back', () => {
    const { z } = upper.root.position,
      place = lower.root.position.z;
    r.pull(1, 1);
    expect(upper.root.position.z - z).toBeCloseTo(mm(CHASSIS.short.pull), 3);
    expect(lower.root.position.z).toBe(place);
    r.pull(1, 0);
    expect(upper.root.position.z).toBe(z);
  });

  it('builds its inside only for a lid that comes off', () => {
    expect(insideAtFirst).toStrictEqual([null, null]);
    r.pull(1, 1, true);
    expect(upper.lid.visible).toBe(false);
    expect(upper.inside?.parts.shell.visible).toBe(true);
    expect(lower.inside).toBeNull();
    r.pull(1, 0);
    expect(upper.lid.visible).toBe(true);
    expect(upper.inside?.parts.shell.visible).toBe(false);
  });

  it('keeps its inside under its lid', () => {
    r.pull(1, 0, true);
    const shell = boxOf(upper.root),
      foot = upper.root.getWorldPosition(new Vector3()).y,
      inside = boxOf(must(upper.inside, 'the inside').parts.shell);
    expect(inside.max.y).toBeLessThanOrEqual(foot + mm(SERVER.h - SERVER.sheet));
    expect(shell.containsBox(inside)).toBe(true);
  });

  it('turns its fans while it runs', () => {
    r.pull(1, 0, true);
    const { rotors: all } = upper,
      rotors = all.filter((o) => o.userData['spin'] === true);
    r.work();
    r.frame(1);
    const at = rotors.map((o) => o.rotation.z);
    r.frame(0.02);
    // (five in the wall, one in each supply)
    expect(rotors).toHaveLength(7);
    expect(rotors.map((o) => o.rotation.z)).not.toStrictEqual(at);
  });
});

describe('the full rack', () => {
  it('is 36 units of the same frame, deeper', () => {
    const size = boxOf(must(full.root.children[0], 'the body')).getSize(new Vector3());
    // (the cable duct hangs beside its rear post, and the brackets of the strips)
    expect(size.x).toBeGreaterThan(boxOf(body).getSize(new Vector3()).x + mm(60));
    expect(size.y).toBeCloseTo(mm(rackHeight(36)), 0);
    expect(size.z).toBeCloseTo(mm(RACKS.full.d), -3);
  });

  it('holds each device of its list in its own units, both kinds of server too', () => {
    const units = FULL_GEAR.flatMap((g) => Array.from({ length: GEAR_UNITS[g.kind] }, (_, k) => g.unit + k));
    expect(new Set(units).size).toBe(units.length);
    expect(Math.max(...units)).toBeLessThanOrEqual(36);
    const deep = full.servers.map((s) => Math.round(boxOf(s.root).getSize(new Vector3()).z / mm(100)));
    expect(new Set(deep).size).toBe(2);
  });

  it('keeps the devices it had when its list changes', () => {
    const [first] = small.servers;
    small.set([...SMALL_GEAR, { unit: 3, kind: 'server', chassis: CHASSIS.short }]);
    expect(small.servers).toHaveLength(2);
    expect(small.servers[0]).toBe(first);
    small.set(SMALL_GEAR);
    expect(small.servers).toHaveLength(1);
    expect(small.rootAt(3)).toBeNull();
  });
});

/** A named part of the upper server. */
const named = (name: string): three.Object3D => must(upper.root.getObjectByName(name), name);
/** The upper server shows an overlay for a second. */
const show = (overlay: 'none' | 'power' | 'air'): void => {
  r.show(1, { ...runningState(), overlay });
  for (let k = 0; k < 10; k++) {
    r.frame(0.1);
  }
  r.see(camAt(mm(900)), 1080);
};
/** Which of the last `n` lights are red. */
function redOf(lamps: three.Object3D, n: number): boolean[] {
  if (!(lamps instanceof InstancedMesh)) {
    throw new TypeError('the lights are copies of one');
  }
  return Array.from({ length: n }, (_, k) => {
    const c = new Color();
    lamps.getColorAt(lamps.count - n + k, c);
    return c.r > c.g;
  });
}
/** Does the upper server's stick 3 draw as a model of its own? */
const stickOwn = (): boolean => upper.root.getObjectByName('server memory 3')?.visible ?? false;
/** The pictures it takes `rack` to build the inside of its first server, a step a millisecond. */
function picturesOf(rack: Rack): number {
  let n = 0,
    now = 100;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 1));
  while (rack.servers[0]?.inside === null && n < 5000) {
    frameTook(1);
    rack.frame(0.016);
    n++;
  }
  clock.mockReturnValue(100);
  return n;
}
/** How many overlays draw. */
const lit = (): number => named('server overlay').children.filter((o) => o.visible).length;

/** How each mesh of the upper server lies in what it moves with: the nearest of the server's anchors over it. */
const lies = (): Map<three.Object3D, number[]> => {
  const anchors = new Set(upper.anchors),
    turning = new Set(upper.rotors),
    out = new Map<three.Object3D, number[]>();
  upper.root.updateMatrixWorld(true);
  const visit = (o: three.Object3D, over: three.Object3D): void => {
    const own = anchors.has(o) ? o : over;
    if (isMesh(o) && o.userData['standIn'] !== true) {
      out.set(o, relative(o, own));
    }
    for (const c of o.children.filter((x) => !turning.has(x))) {
      visit(c, own);
    }
  };
  visit(upper.root, upper.root);
  return out;
};
/** The place of `o` in the frame of `over`, to a hundredth. */
function relative(o: three.Object3D, over: three.Object3D): number[] {
  const m = over.matrixWorld.clone().invert().multiply(o.matrixWorld);
  return m.elements.map((v) => Math.round(v * 100) / 100 + 0);
}

describe('the state of a server', () => {
  it('moves nothing by itself that the stand-ins do not know of', () => {
    r.pull(1, 1, true);
    const before = lies(),
      parts = ['heatsink', 'plate', 'cpu', 'dimm', 'fan', 'caddy', 'psu', 'card'] as const,
      out = Object.fromEntries(parts.map((p) => [p, upper.at[p].map(() => 0.6)]));
    r.pose(1, { guide: 0.6, riser: 0.6, ...out });
    const after = lies(),
      strays = [...before.keys()].filter((o) => String(after.get(o)) !== String(before.get(o)));
    expect(before.size).toBeGreaterThan(100);
    expect(strays.map((o) => o.name)).toStrictEqual([]);
    r.pose(1, shutPose());
  });

  it('draws one overlay at a time over an open server, and none when it goes', () => {
    r.pull(1, 1, true);
    show('power');
    expect(lit()).toBe(1);
    show('air');
    expect(lit()).toBe(1);
    show('none');
    expect(lit()).toBe(0);
  });

  it('shows a fan that failed by a red lamp on it, and the others by a green one', () => {
    r.pull(1, 1, true);
    const state = runningState(),
      lamps = must(
        upper.rotors.find((o) => o.name === 'server lights'),
        'its lights',
      );
    r.show(1, { ...state, fans: state.fans.map((f, k) => ({ ...f, failed: k === 2 })) });
    // (it blinks: the first half of a second it is lit)
    expect(redOf(lamps, 5)).toStrictEqual([false, false, true, false, false]);
    r.show(1, state);
  });

  it('opens a supply only from near', () => {
    r.pull(1, 1, true);
    r.see(camAt(mm(3000)), 1080);
    const supply = named('server supply 1'),
      lid = must(supply.getObjectByName('server supply lid'), 'its lid'),
      parts = must(lid.parent, 'its body').children.length;
    expect(lid.visible).toBe(true);
    const cam = camAt(0);
    cam.position.copy(supply.getWorldPosition(new Vector3())).add(new Vector3(mm(37), mm(120), -mm(90)));
    r.see(cam, 1080);
    expect(lid.visible).toBe(false);
    expect(lid.parent?.children).toHaveLength(parts + 1);
    r.see(camAt(mm(3000)), 1080);
    expect(lid.visible).toBe(true);
  });
});

describe('the cost of an open server', () => {
  it('is less than the open PC: 165 draws and 480,000 vertices near', () => {
    r.pull(1, 1, true);
    r.see(camAt(mm(900)), 1080);
    const all = drawn({ root: body });
    expect(all.draws).toBeLessThanOrEqual(165);
    expect(all.vertices).toBeLessThanOrEqual(480_000);
  });

  it('draws nothing of what a shut lid covers', () => {
    r.pull(1, 0);
    r.see(camAt(mm(520)), 1080);
    const hidden = ['server inside', 'server memory', 'server riser', 'server power board', 'server supply 0'],
      seen: string[] = [];
    upper.root.traverseVisible((o) => {
      seen.push(o.name);
    });
    expect(hidden.filter((name) => seen.includes(name))).toStrictEqual([]);
  });

  it('gives a stick its own model while it moves, and takes it back', () => {
    r.pull(1, 1, true);
    expect(stickOwn()).toBe(false);
    r.pose(1, { dimm: [0, 0, 0, 0.5, 0, 0, 0, 0] });
    expect(stickOwn()).toBe(true);
    r.pose(1, shutPose());
    expect(stickOwn()).toBe(false);
  });

  it('builds the inside a little a picture once the camera has the server in reach', () => {
    const [first] = small.servers;
    small.see(camAt(mm(900)), 1080);
    small.frame(0.016);
    expect(first?.inside, 'nothing behind the loading picture').toBeNull();
    booted.value = true;
    small.see(camAt(mm(900)), 1080);
    expect(picturesOf(small)).toBeGreaterThan(5);
    expect(first?.inside?.shown).toBe(false);
  });
});

/** The colours of a set of lights. */
function colours(lamps: three.Object3D): number[] {
  if (!(lamps instanceof InstancedMesh)) {
    throw new TypeError('the lights are copies of one');
  }
  return Array.from({ length: lamps.count }, (_, k) => {
    const c = new Color();
    lamps.getColorAt(k, c);
    return c.getHex();
  });
}

describe('the rack from afar', () => {
  it('draws within its budget with the full rack: 40 draws, 150,000 vertices for both, however many servers', () => {
    expect(shutFar.draws + fullFar.draws).toBeLessThanOrEqual(40);
    expect(shutFar.vertices + fullFar.vertices).toBeLessThanOrEqual(150_000);
  });

  it('draws the half rack in 60 draws and 150,000 vertices once a server was open, 70 once it showed an overlay', () => {
    const near = drawn();
    r.see(camAt(60_000), 1080);
    const far = drawn();
    expect(openedFar.draws).toBeLessThanOrEqual(60);
    expect(openedFar.vertices).toBeLessThanOrEqual(150_000);
    // (a part that glowed has its own materials from then on)
    expect(far.draws).toBeLessThanOrEqual(70);
    expect(far.vertices).toBeLessThanOrEqual(150_000);
    expect(far.draws).toBeLessThan(near.draws);
  });

  it('shows the lights of all its servers as one set, in their colours', () => {
    r.show(0, { ...runningState(), find: true, fault: true });
    r.frame(0.1);
    r.see(camAt(60_000), 1080);
    const own = must(lower.root.getObjectByName('server lights'), 'the lights'),
      set = must(r.root.getObjectByName('rack lights from afar'), 'the set'),
      tones = colours(own);
    expect([own, set].map((o) => o.layers.isEnabled(0))).toStrictEqual([false, true]);
    expect(colours(set).slice(0, tones.length)).toStrictEqual(tones);
    r.see(camAt(mm(520)), 1080);
    expect([own, set].map((o) => o.layers.isEnabled(0))).toStrictEqual([true, false]);
  });

  it('draws all its parts again from near', () => {
    const near = drawn();
    r.see(camAt(60_000), 1080);
    r.see(camAt(mm(520)), 1080);
    expect(drawn()).toStrictEqual(near);
  });

  it('gives a server that is out its own stand-ins, and takes them back', () => {
    r.see(camAt(60_000), 1080);
    const shut = drawn();
    r.pull(1, 0.5);
    r.see(camAt(60_000), 1080);
    expect(drawn().draws).toBeGreaterThan(shut.draws);
    r.pull(1, 0);
    r.see(camAt(60_000), 1080);
    expect(drawn()).toStrictEqual(shut);
  });
});
