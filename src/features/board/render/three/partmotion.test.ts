// A part's motion as Build my PC's stage and the game both play it (`partmotion.ts`): the first pose, the steps, the settle and the end.
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { PSU_COVER } from './basement3d';
import { LEVER_OPEN } from './boardhw3d';
import { motionFor, motionSeconds } from './buildmotion';
import {
  SETTLE_SECONDS,
  coverOf,
  coverOff,
  endMotion,
  readySocket,
  startHoses,
  startMotion,
  stepMotion,
} from './partmotion';

const SEAT = [50, 60, 70] as const;

/** A machine's root with a DIMM socket (two latches), a CPU socket's lever and a part at its seat. */
function bench() {
  const root = new Group(),
    socket = new Group(),
    north = new Group(),
    south = new Group(),
    lever = new Group(),
    mat = new MeshStandardMaterial(),
    part = new Mesh(new BoxGeometry(10, 100, 30), mat);
  north.userData['latchEnd'] = -1;
  south.userData['latchEnd'] = 1;
  socket.userData['dimm'] = 'dimm0';
  socket.add(north, south);
  lever.userData['leverOf'] = 'cpu0';
  part.position.set(...SEAT);
  root.add(socket, lever, part);
  return { root, north, south, lever, mat, part };
}

const one = (m: threeTypes.Material | threeTypes.Material[]): threeTypes.Material => {
  if (Array.isArray(m)) {
    throw new TypeError('expected one material');
  }
  return m;
};

/** The loop's hoses as a motion drives them: a root to show and hide, and the two calls that pose them. */
const hoses = () => ({
  root: new Group().add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial())),
  pose: vi.fn<(slide: number, offset: readonly number[], steps: number) => void>(),
  rest: vi.fn<() => void>(),
});

describe('a part on its way in', () => {
  it('starts far from its seat, see-through, its latches open', () => {
    const { root, north, south, mat, part } = bench();
    const a = startMotion(root, [part], { kind: 'ram', dir: 'in', slot: 'dimm0' });
    expect(part.position.z).toBeGreaterThan(SEAT[2] + 1000);
    expect(one(part.material)).not.toBe(mat); // (its own copy: the other sticks share `mat`)
    expect(one(part.material).transparent).toBe(true);
    expect(one(part.material).opacity).toBe(0);
    expect(mat.opacity).toBe(1);
    expect(a.latches).toStrictEqual([north, south]);
    expect(north.rotation.x).toBeCloseTo(-0.5);
    expect(south.rotation.x).toBeCloseTo(0.5);
  });

  it('settles past its seat, then ends at it: solid, shown, its latches shut', () => {
    const { root, north, south, mat, part } = bench();
    const a = startMotion(root, [part], { kind: 'ram', dir: 'in', slot: 'dimm0' }),
      total = motionSeconds(motionFor('ram'));
    expect(stepMotion(a, total / 2).ended).toBe(false);
    expect(one(part.material)).not.toBe(mat);
    // (the way is done: the settle still plays, the stick dips past its seat)
    expect(stepMotion(a, total / 2).ended).toBe(false);
    expect(stepMotion(a, SETTLE_SECONDS / 6).ended).toBe(false);
    expect(part.position.z).toBeLessThan(SEAT[2]);
    expect(stepMotion(a, SETTLE_SECONDS).ended).toBe(true);
    expect(part.position.toArray()).toStrictEqual([...SEAT]);
    expect(part.visible).toBe(true);
    expect(part.material).toBe(mat);
    expect(north.rotation.x).toBeCloseTo(0);
    expect(south.rotation.x).toBeCloseTo(0);
  });

  it('calls no `done` itself: the player of the last step does', () => {
    const { root, part } = bench(),
      done = vi.fn<() => void>();
    const a = startMotion(root, [part], { kind: 'ram', dir: 'in', done });
    expect(stepMotion(a, 60).ended).toBe(true);
    expect(done).not.toHaveBeenCalled();
    expect(a.done).toBe(done);
  });
});

describe('a part on its way out', () => {
  it('starts at its seat, solid, its latches shut', () => {
    const { root, north, part } = bench();
    startMotion(root, [part], { kind: 'ram', dir: 'out', slot: 'dimm0' });
    expect(part.position.toArray()).toStrictEqual([...SEAT]);
    expect(one(part.material).opacity).toBe(1);
    expect(north.rotation.x).toBeCloseTo(0);
  });

  it('ends hidden, with no settle, its latches left open and its material its own again', () => {
    const { root, north, south, mat, part } = bench();
    const a = startMotion(root, [part], { kind: 'ram', dir: 'out', slot: 'dimm0' }),
      total = motionSeconds(motionFor('ram'));
    expect(stepMotion(a, total - 0.01).ended).toBe(false);
    expect(one(part.material).opacity).toBeLessThan(0.1);
    expect(stepMotion(a, 0.02).ended).toBe(true);
    expect(part.visible).toBe(false);
    expect(part.material).toBe(mat);
    expect(north.rotation.x).toBeCloseTo(-0.5);
    expect(south.rotation.x).toBeCloseTo(0.5);
  });

  it('stands at its seat again, shown, when the motion is called off', () => {
    const { root, north, mat, part } = bench();
    const a = startMotion(root, [part], { kind: 'ram', dir: 'out', slot: 'dimm0' });
    stepMotion(a, motionSeconds(motionFor('ram')) * 0.8);
    expect(part.position.z).toBeGreaterThan(SEAT[2]);
    endMotion(a, true);
    expect(part.position.toArray()).toStrictEqual([...SEAT]);
    expect(part.visible).toBe(true);
    expect(part.material).toBe(mat);
    expect(north.rotation.x).toBeCloseTo(0);
  });

  it('lifts the load lever of a CPU, and leaves the DIMM latches alone', () => {
    const { root, north, lever, part } = bench();
    const a = startMotion(root, [part], { kind: 'cpu', dir: 'out', slot: 'cpu0' });
    expect(a.latches).toStrictEqual([lever]);
    expect(lever.rotation.y).toBeCloseTo(0);
    stepMotion(a, 60);
    expect(lever.rotation.y).toBeCloseTo(LEVER_OPEN);
    expect(north.rotation.x).toBeCloseTo(0);
  });
});

describe('a socket and a shroud cover round a motion', () => {
  it('opens the latches of a socket whose part waits its turn to go in', () => {
    const { root, north, south, lever } = bench();
    readySocket(root, 'ram', 'dimm0');
    expect(north.rotation.x).toBeCloseTo(-0.5);
    expect(south.rotation.x).toBeCloseTo(0.5);
    expect(lever.rotation.y).toBeCloseTo(0);
    readySocket(root, 'cpu', 'cpu0');
    expect(lever.rotation.y).toBeCloseTo(LEVER_OPEN);
    readySocket(root, 'ram', 'dimm1'); // (no such socket: nothing moves)
    expect(north.rotation.x).toBeCloseTo(-0.5);
  });

  it('finds the cover for a power supply only, holds it off out of sight and puts it back', () => {
    const { root } = bench(),
      cover = new Group();
    cover.name = PSU_COVER;
    cover.position.set(1, 2, 3);
    root.add(cover);
    expect(coverOf(root, 'psu')).toBe(cover);
    expect(coverOf(root, 'ram')).toBeNull();
    const back = coverOff(cover);
    expect(cover.visible).toBe(false);
    expect(cover.position.toArray()).not.toStrictEqual([1, 2, 3]);
    back();
    expect(cover.visible).toBe(true);
    expect(cover.position.toArray()).toStrictEqual([1, 2, 3]);
  });
});

describe("the loop's hoses", () => {
  it('are driven by the pose, and end at rest: hidden when they came off, shown when they went on', () => {
    const off = hoses();
    off.root.visible = false;
    const a = startHoses(off, 'out');
    expect(off.root.visible).toBe(true);
    expect(off.pose).toHaveBeenCalledOnce();
    expect(stepMotion(a, 1 / 60).ended).toBe(false);
    expect(off.pose).toHaveBeenCalledTimes(2);
    expect(stepMotion(a, 60).ended).toBe(true);
    expect(off.rest).toHaveBeenCalledOnce();
    expect(off.root.visible).toBe(false);

    const on = hoses(),
      way = motionSeconds(motionFor('hoses'));
    const b = startHoses(on, 'in');
    // (a driven motion has no settle: it ends with its way)
    expect(stepMotion(b, way).ended).toBe(true);
    expect(on.root.visible).toBe(true);
  });
});
