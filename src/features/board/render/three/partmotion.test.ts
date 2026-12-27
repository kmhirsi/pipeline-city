// A part's motion as Build my PC's stage and the game both play it (`partmotion.ts`): the first pose, the steps, the settle and the end.
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type * as threeTypes from 'three';
import * as contacts from '@/app/audio/contacts';
import { must } from '@/core/render/must';
import { tag } from '@/core/render/three/pick';
import { PSU_COVER } from './basement3d';
import { LEVER_OPEN } from './boardhw3d';
import { motionFor, motionSeconds } from './buildmotion';
import { fixing } from './motion/fixings';
import {
  SETTLE_SECONDS,
  assemblyOf,
  coverOf,
  coverOff,
  endMotion,
  motionOf,
  partObject,
  readySocket,
  startHoses,
  startMotion,
  stepMotion,
  turnBack,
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
  live: vi.fn<() => void>(),
  stand: vi.fn<(shown: boolean) => void>(),
});

/** What is reported while `act` runs. */
function heard(act: () => void): contacts.Contact[] {
  const out: contacts.Contact[] = [];
  contacts.hearContacts((c) => {
    out.push(c);
  });
  act();
  contacts.hearContacts(null);
  return out;
}

describe('what is heard of a part', () => {
  it('is each touch of its motion, once', () => {
    const { root, part } = bench(),
      a = startMotion(root, [part], { kind: 'ram', dir: 'in', slot: 'dimm0' });
    const all = heard(() => {
      while (!stepMotion(a, 1 / 60).ended) {
        // (frame by frame to its end)
      }
    });
    expect(all).toStrictEqual(['seat', 'fix', 'shut'].map((at) => ({ what: 'part', kind: 'ram', at })));
  });

  it('is nothing while the plug hand moves a cable for it (the hand is heard itself)', () => {
    const { root, part } = bench(),
      a = startMotion(root, [part], { kind: 'ram', dir: 'out', slot: 'dimm0' });
    a.held = (): boolean => true;
    expect(
      heard(() => {
        stepMotion(a, 10);
      }),
    ).toStrictEqual([]);
  });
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
    // (the stick touches its seat as its latches start to close, and dips past it)
    const landed = total - must(motionFor('ram').keys[0], 'the latches').sec;
    expect(stepMotion(a, landed - total / 2).ended).toBe(false);
    expect(part.position.z).toBeCloseTo(SEAT[2]);
    expect(stepMotion(a, SETTLE_SECONDS / 2).ended).toBe(false);
    expect(part.position.z).toBeLessThan(SEAT[2] - 10);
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

/** A drive in its bay, its cables (a pick of them is a pick of the drive) and a screw on it. */
function bay() {
  const { root, part, mat } = bench(),
    cables = tag(new Group(), 'dev9').add(new Mesh(new BoxGeometry(1, 1, 1), mat)),
    screw = new Group();
  cables.userData['along'] = 'dev9';
  root.remove(part);
  part.add(fixing(screw, { of: '', slide: [0, 0, 70] }));
  root.add(cables, tag(part, 'dev9'));
  return { root, part, cables, screw };
}

/** The motions of the VRM heat sink and of its fan beside a cooler. */
function sinkBy(cooler: string): string[] {
  const board = { tier: 2, caseTier: 2, nextId: 0, devices: [{ id: 'dev1', spec: cooler, slot: 'cooler0' }] };
  return [motionOf('vrm-sink', 'vrm-sink0', board), motionOf('fan', 'vrm-sink0.fan0', board)];
}

describe('what works with a part as it goes', () => {
  it('the cables of a drive come first in the machine, and yet the drive is what moves; they fade and hide with it', () => {
    const { root, part, cables } = bay();
    expect(partObject(root, 'dev9', 'storage')).toBe(part);
    const a = startMotion(root, [part], { kind: 'tray', dir: 'out', slot: 'sata2' }),
      total = motionSeconds(motionFor('tray'));
    stepMotion(a, total * 0.6);
    expect(part.position.z).toBeGreaterThan(SEAT[2] + 500);
    expect(cables.position.z).toBe(0);
    stepMotion(a, total);
    expect([part.visible, cables.visible]).toStrictEqual([false, false]);
    endMotion(a, true);
    expect([part.visible, cables.visible]).toStrictEqual([true, true]);
  });

  it('its screw backs out while the part holds still, and is home again when the motion is called off', () => {
    const { root, part, screw } = bay(),
      a = startMotion(root, [part], { kind: 'nic', dir: 'out', slot: 'pcie1' });
    stepMotion(a, must(motionFor('nic').keys[0], 'the screw').sec);
    expect(screw.position.z).toBeCloseTo(70);
    expect(part.position.toArray()).toStrictEqual([...SEAT]);
    endMotion(a, true);
    expect(screw.position.z).toBe(0);
  });

  it('turns back where it is: a part on its way out goes in again from there', () => {
    const { root, part } = bench(),
      a = startMotion(root, [part], { kind: 'gpu', dir: 'out', slot: 'pcie0' });
    stepMotion(a, 1);
    const at = part.position.toArray();
    turnBack(a);
    stepMotion(a, 0);
    expect(part.position.distanceTo(new Vector3(...at))).toBeLessThan(1e-6);
    expect(stepMotion(a, 0.1).ended).toBe(false);
    expect(part.position.z).toBeLessThan(at[2]);
    expect(stepMotion(a, 5).ended).toBe(true);
    expect(part.position.toArray()).toStrictEqual([...SEAT]);
    expect(part.visible).toBe(true);
  });

  it('the contacts under a CPU show as it comes off, and are out of sight again under one at its seat', () => {
    const { root, part } = bench(),
      pads = new Group();
    pads.userData['under'] = 'cpu0';
    pads.visible = false;
    root.add(pads);
    const a = startMotion(root, [part], { kind: 'cpu', dir: 'out', slot: 'cpu0' });
    expect(pads.visible).toBe(true);
    stepMotion(a, 60);
    expect(pads.visible).toBe(true);
    endMotion(a, true);
    expect(pads.visible).toBe(false);
    readySocket(root, 'cpu', 'cpu0');
    expect(pads.visible).toBe(true);
    stepMotion(startMotion(root, [part], { kind: 'cpu', dir: 'in', slot: 'cpu0' }), 60);
    expect(pads.visible).toBe(false);
  });

  it("a heat sink's fan leaves by the end of its housing that is free; the VRM sink comes out from under a tower first", () => {
    expect(['vrm-sink0.fan0', 'ram-sink0.fan0'].map((s) => motionOf('fan', s))).toStrictEqual([
      'fan-sink',
      'fan-sink-east',
    ]);
    expect(sinkBy('cooler0')).toStrictEqual(['vrm-sink', 'fan-sink']);
    expect(sinkBy('cooler1')).toStrictEqual(['vrm-sink-under', 'fan-sink-under']);
    expect(sinkBy('cooler2')).toStrictEqual(['vrm-sink', 'fan-sink']);
  });

  it('a radiator and its assembly leave their own panel: down off the top one, back off the front one', () => {
    expect(motionOf('radiator', 'rad-top')).toBe('radiator');
    expect(motionOf('radiator', 'rad-front')).toBe('radiator-front');
    expect([assemblyOf('rad-top'), assemblyOf('rad-front')]).toStrictEqual(['assembly', 'assembly-front']);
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
    const off = hoses(),
      a = startHoses(off, 'out');
    expect(off.live).toHaveBeenCalledOnce();
    expect(off.pose).toHaveBeenCalledOnce();
    expect(stepMotion(a, 1 / 60).ended).toBe(false);
    expect(off.pose).toHaveBeenCalledTimes(2);
    expect(stepMotion(a, 60).ended).toBe(true);
    expect(off.stand).toHaveBeenCalledExactlyOnceWith(false);

    const on = hoses(),
      way = motionSeconds(motionFor('hoses'));
    const b = startHoses(on, 'in');
    // (a driven motion has no settle: it ends with its way)
    expect(stepMotion(b, way).ended).toBe(true);
    expect(on.stand).toHaveBeenCalledExactlyOnceWith(true);
  });
});
