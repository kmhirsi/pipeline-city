import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh } from 'three';
import type * as threeTypes from 'three';
import { mat } from './materials';
import { PartLod, drawnMeshes } from './partlod';

const FAR = 0.01;

const box = (color: number, x: number): Mesh => {
  const o = new Mesh(new BoxGeometry(10, 10, 10), mat(color));
  o.position.x = x;
  return o;
};

/** Two anchors of small boxes, with the stand-ins on and a pace. */
function paced() {
  const root = new Group(),
    a = new Group(),
    b = new Group();
  a.add(box(0xff_00_00, 0), box(0x00_ff_00, 40), box(0x00_00_ff, 80));
  b.add(box(0xff_ff_00, 200), box(0x00_ff_ff, 240));
  root.add(a, b);
  const lod = new PartLod(root, () => ({ anchors: [a, b] }));
  lod.update(FAR);
  lod.pace = 1000;
  return { root, a, b, lod };
}

const under = (lod: PartLod, anchor: threeTypes.Object3D): threeTypes.Mesh[] =>
  lod.standIns.filter((s) => s.parent === anchor);

/** The meshes an anchor's stand-ins draw for. */
const joined = (lod: PartLod, anchor: threeTypes.Object3D): threeTypes.Mesh[] =>
  under(lod, anchor).flatMap((s) => lod.sourcesOf(s));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.advanceTimersByTime(10_000);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the stand-ins made again at a pace', () => {
  it('draws the parts of a changed set at once, and makes its stand-in when the model rests', () => {
    const { root, a, b, lod } = paced(),
      [other] = under(lod, b);
    expect(drawnMeshes(root)).toBe(2);
    a.children[0]?.removeFromParent();
    lod.renew(a);
    // the two boxes left draw themselves; the other anchor's stand-in stays
    expect(under(lod, a)).toHaveLength(0);
    expect(drawnMeshes(root)).toBe(3);
    lod.update(FAR);
    expect(drawnMeshes(root)).toBe(3);
    vi.advanceTimersByTime(600);
    lod.update(FAR);
    expect(under(lod, a)).toHaveLength(1);
    expect(drawnMeshes(root)).toBe(2);
    expect(under(lod, b)).toStrictEqual([other]);
  });

  it('keeps a stand-in whose meshes are the same, and takes in a new mesh', () => {
    const { root, a, lod } = paced(),
      [was] = under(lod, a);
    lod.renew(a);
    vi.advanceTimersByTime(600);
    lod.update(FAR);
    expect(under(lod, a)).toStrictEqual([was]);
    a.add(box(0x12_34_56, 120));
    lod.renew(a);
    // (the old one still draws for its three)
    expect(drawnMeshes(root)).toBe(3);
    vi.advanceTimersByTime(600);
    lod.update(FAR);
    expect(under(lod, a)).not.toStrictEqual([was]);
    expect(joined(lod, a)).toHaveLength(4);
    expect(drawnMeshes(root)).toBe(2);
  });

  it('waits while a part is held', () => {
    const { root, a, b, lod } = paced();
    a.children[0]?.removeFromParent();
    lod.renew(a);
    lod.hold([b]);
    vi.advanceTimersByTime(600);
    lod.update(FAR);
    expect(under(lod, a)).toHaveLength(0);
    lod.hold([]);
    lod.update(FAR);
    expect(drawnMeshes(root)).toBe(2);
  });

  it('spreads the work over updates, and frees what a change cuts short', () => {
    const { root, a, lod } = paced();
    lod.pace = 1;
    const now = vi.spyOn(performance, 'now');
    let t = 20_000;
    now.mockImplementation(() => (t += 0.6)); // each look at the clock costs: two steps an update at most
    a.children[0]?.removeFromParent();
    lod.renew(a);
    t += 600;
    lod.update(FAR);
    expect(under(lod, a)).toHaveLength(0);
    // a change now: the work starts again with what stands
    a.add(box(0x65_43_21, 160));
    lod.renew(a);
    t += 600;
    for (let i = 0; i < 40; i++) {
      lod.update(FAR);
    }
    now.mockRestore();
    expect(joined(lod, a)).toHaveLength(3);
    lod.dispose();
    expect(drawnMeshes(root)).toBe(5);
  });
});
