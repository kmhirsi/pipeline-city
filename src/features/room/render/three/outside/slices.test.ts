import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Slices, lotsOf } from './slices';

const even = { cost: (n: number) => n, first: 0, last: 0, stay: () => false };

describe('lotsOf', () => {
  it('keeps the order, loses nothing, and shares the cost', () => {
    const items = [1, 1, 1, 3, 1, 1, 1, 3],
      lots = lotsOf(items, { ...even, n: 3 });
    expect(lots.flat()).toStrictEqual(items);
    for (const lot of lots) {
      expect(lot.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(6);
    }
  });

  it("leaves room in the first and the last lot for the picture's other work, and keeps what must wait", () => {
    const sizes = (first: number, last: number): number[] =>
      lotsOf([1, 1, 1, 1], { ...even, n: 2, first, last }).map((l) => l.length);
    expect(sizes(0, 2)).toStrictEqual([3, 1]);
    expect(sizes(2, 0)).toStrictEqual([1, 3]);
    expect(lotsOf([5, 1], { ...even, n: 3, stay: (n) => n === 1 }).at(-1)).toContain(1);
  });
});

/** A scene of a depth, three boxes (one in a box), a hidden one, and a pane of glass. */
function town(): { scene: Scene; all: Mesh[]; glass: Mesh } {
  const scene = new Scene(),
    g = new BoxGeometry(),
    solid = new MeshBasicMaterial(),
    group = new Group();
  const a = new Mesh(g, solid),
    b = new Mesh(g, solid),
    c = new Mesh(g, solid),
    hidden = new Mesh(g, solid),
    glass = new Mesh(g, new MeshBasicMaterial({ transparent: true })),
    depth = new Mesh(g, solid);
  depth.renderOrder = -1;
  hidden.visible = false;
  a.add(depth);
  group.add(glass, b);
  scene.add(group, a, c, hidden);
  return { scene, all: [a, b, c, depth, glass], glass };
}

describe('Slices', () => {
  it('draws each mesh once, the depth first and the glass last, and leaves the scene as it was', () => {
    const { scene, all, glass } = town(),
      slices = new Slices(),
      maps = { autoUpdate: true, needsUpdate: false },
      shown: Mesh[][] = [];
    slices.begin(scene, 3);
    for (let i = 0; i < 3; i++) {
      expect(slices.last).toBe(i === 2);
      slices.next(maps, () => {
        shown.push(all.filter((m) => m.layers.isEnabled(0)));
      });
    }
    expect(shown.flat()).toHaveLength(all.length);
    expect(new Set(shown.flat()).size).toBe(all.length);
    expect(shown[0]?.some((m) => m.renderOrder === -1)).toBe(true);
    expect(shown[2]).toContain(glass);
    expect(all.every((m) => m.layers.mask === 1)).toBe(true);
  });
});
