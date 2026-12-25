// The screws, latches and plugs that a motion works while the part holds still (`fixings.ts`), and the models that have them.
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { instanced } from '@/core/render/three/geometry';
import { motionFor, motionSeconds } from '../buildmotion';
import { slotHardware } from '../boardhw3d';
import { coolerModel } from '../cooler3d';
import { trayModel } from '../drivetray3d';
import { fixing, fixingsOf, workFixings, workedAt } from './fixings';

const card = motionFor('gpu'),
  [screwSec = 0, latchSec = 0, riseSec = 0] = card.keys.map((k) => k.sec);

describe('when a fixing is worked', () => {
  it('a screw turns out in the first hold and stays out', () => {
    expect(workedAt(card, 0, {})).toBe(0);
    expect(workedAt(card, screwSec / 2, {})).toBeCloseTo(0.5, 6);
    expect(workedAt(card, screwSec, {})).toBe(1);
    expect(workedAt(card, motionSeconds(card), {})).toBe(1);
  });

  it('a latch waits for its own hold, and springs back once the part is off its seat', () => {
    const latch = { step: 1, springs: true };
    expect(workedAt(card, screwSec, latch)).toBe(0);
    expect(workedAt(card, screwSec + latchSec, latch)).toBe(1);
    expect(workedAt(card, screwSec + latchSec + riseSec, latch)).toBe(1);
    expect(workedAt(card, motionSeconds(card), latch)).toBe(0);
  });

  it('a motion with no hold works nothing', () => {
    expect(workedAt(motionFor('tpm'), 0.2, {})).toBe(0);
  });
});

describe('a fixing', () => {
  it('moves from the pose it was built in, and back to it', () => {
    const screw = new Group();
    screw.position.set(5, 6, 7);
    fixing(screw, { of: '', turn: [0, 0, 3], slide: [0, 0, 70] });
    workFixings([screw], card, screwSec);
    expect([...screw.position.toArray(), screw.rotation.z]).toStrictEqual([5, 6, 77, 3]);
    workFixings([screw], card, 0);
    expect([...screw.position.toArray(), screw.rotation.z]).toStrictEqual([5, 6, 7, 0]);
  });

  it("is found on the part, and at the part's socket by its name", () => {
    const root = new Group(),
      part = new Group(),
      on = fixing(new Group(), { of: '' }),
      at = fixing(new Group(), { of: 'pcie0' }),
      other = fixing(new Group(), { of: 'pcie1' });
    part.add(on);
    root.add(at, other, part);
    expect(fixingsOf(root, [part], 'pcie0')).toStrictEqual([at, on]);
    expect(fixingsOf(root, [part], '')).toStrictEqual([on]);
  });
});

/** How far out each copy is. */
const outs = (o: threeTypes.InstancedMesh): number[] =>
  Array.from({ length: o.count }, (_, i) => {
    const m = new Matrix4();
    o.getMatrixAt(i, m);
    return new Vector3().setFromMatrixPosition(m).z;
  });

describe("a cooler's four nuts", () => {
  it('come off one after the other, each on its own stud, and are home again at rest', () => {
    const spots = [0, 1, 2, 3].map((x) => ({ x, y: 0, z: 5 })),
      at = instanced(new BoxGeometry(), new MeshStandardMaterial(), spots),
      all = fixing(new Group().add(at), { of: '', turn: [0, 0, 3], slide: [0, 0, 100], each: 0.2 }),
      pump = motionFor('pump'),
      [undo = 0] = pump.keys.map((k) => k.sec);
    workFixings([all], pump, undo / 2);
    const half = outs(at);
    expect(half).toStrictEqual(half.toSorted((a, b) => b - a));
    expect(new Set(half).size).toBe(4);
    workFixings([all], pump, undo);
    expect(outs(at).map((z) => Math.round(z))).toStrictEqual([105, 105, 105, 105]);
    workFixings([all], pump, 0);
    expect(outs(at)).toStrictEqual([5, 5, 5, 5]);
  });

  it.each(['cooler-liquid', 'cooler-tower'])('the %s has them as fixings of its own', (visual) => {
    const { root } = coolerModel(visual, []);
    expect(fixingsOf(root, [root], '')).toHaveLength(1);
  });
});

describe('the models', () => {
  it('each PCIe slot has its latch, on a hinge at its foot: its lip swings away from the slot', () => {
    const hw = slotHardware(),
      latches = fixingsOf(hw, [], 'pcie0');
    expect(latches).toHaveLength(1);
    expect(fixingsOf(hw, [], 'pcie1')).toHaveLength(1);
    workFixings(latches, card, screwSec + latchSec);
    expect(latches[0]?.rotation.y).toBeCloseTo(0.45, 6);
    workFixings(latches, card, 0);
    expect(latches[0]?.rotation.y).toBe(0);
  });

  it('a tray with a drive has a grip that slides; an empty one has none, so it stays one with its cage', () => {
    const full = trayModel('gamer', 'hdd'),
      bare = trayModel('gamer');
    expect(fixingsOf(full, [full], '')).toHaveLength(1);
    expect(fixingsOf(bare, [bare], '')).toHaveLength(0);
  });
});
