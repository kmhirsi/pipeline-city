import { assert, describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PointLight,
  Scene,
  Vector3,
} from 'three';
import type * as threeTypes from 'three';
import { cheapMaterials } from '@/core/render/three/cheapmaterials';
import { KINDS, deal, drawLot, glowOnly, roomOf } from './glowroom';

const blacks = Array.from({ length: 2 * KINDS }, () => new MeshBasicMaterial({ color: 0 }));

describe('a room drawn in lots', () => {
  const box = new BoxGeometry(),
    wall = new MeshStandardMaterial(),
    lamp = new MeshStandardMaterial({ emissive: new Color(0xff_ff_ff) }),
    pane = new MeshStandardMaterial({ transparent: true });

  /** Three walls (one on another), a lamp, a hidden wall, a pane of glass, and a light, two of them in a group. */
  function room(): { scene: Scene; seen: Mesh[]; glass: Mesh; light: PointLight; top: Mesh; group: Group } {
    const a = new Mesh(box, wall),
      top = new Mesh(box, wall),
      b = new Mesh(box, wall),
      l = new Mesh(box, lamp),
      hidden = new Mesh(box, wall),
      glass = new Mesh(box, pane),
      light = new PointLight(0xff_ff_ff, 5),
      group = new Group().add(glass, b);
    hidden.visible = false;
    a.add(top);
    return {
      scene: new Scene().add(light, group, a, l, hidden),
      seen: [a, top, b, l, glass],
      glass,
      light,
      top,
      group,
    };
  }

  it('draws each thing once with the lights off, the glass last, and puts the room back', () => {
    const { scene, seen, glass, light, top } = room(),
      { children } = scene,
      list = roomOf(scene, blacks, { n: 2 }),
      drew: threeTypes.Object3D[][] = [];
    for (const lot of [0, 1]) {
      drawLot(list, lot, () => {
        const now: threeTypes.Object3D[] = [];
        scene.traverse((o) => now.push(o));
        drew.push(now.filter((o) => o instanceof Mesh));
        expect(now).toContain(light);
        expect(light.intensity).toBe(0);
      });
      expect([light.intensity, wall.envMapIntensity, scene.children, scene.matrixWorldAutoUpdate]).toStrictEqual([
        5,
        1,
        children,
        true,
      ]);
      expect(lamp.emissiveIntensity).toBe(1);
    }
    expect(drew.flat()).toHaveLength(seen.length);
    expect(new Set(drew.flat())).toStrictEqual(new Set(seen));
    expect(drew[1]).toContain(glass);
    expect(top.parent?.children).toStrictEqual([top]);
    expect(top.material).toBe(wall);
  });

  it('gives the lot with the glass fewer solid things, and loses none', () => {
    const solids = Array.from({ length: 10 }, (_, i) => i),
      sizes = (clear: number[], n: number): number[] => {
        const lots = deal(solids, clear, n);
        expect(lots.flat()).toStrictEqual([...solids, ...clear]);
        return lots.map((l) => l.length);
      };
    expect(sizes([], 1)).toStrictEqual([10]);
    expect(sizes([90, 91], 2)).toStrictEqual([7, 5]);
    expect(sizes([90, 91, 92, 93, 94, 95, 96, 97, 98, 99], 3)).toStrictEqual([10, 0, 10]);
  });

  it('leaves out the black things too small to hide anything from the eye, not the glowing ones nor the near ones', () => {
    const { scene, seen, glass } = room(),
      glowing = seen.find((o) => o.material === lamp),
      listed = (z: number): threeTypes.Object3D[] => {
        const { lots } = roomOf(scene, blacks, { eye: new Vector3(0, 0, z) });
        return lots.flat().map(({ o }) => o);
      };
    box.computeBoundingSphere();
    const far = new Set(listed(1000));
    expect(far).toStrictEqual(new Set([glowing, glass]));
    expect(listed(10)).toHaveLength(seen.length);
  });

  it('leaves out what has gone from the room, or is hidden, since the list was made', () => {
    const { scene, group, top } = room(),
      list = roomOf(scene, blacks);
    group.removeFromParent();
    top.visible = false;
    let n = 0;
    drawLot(list, 0, () => {
      n = scene.children.filter((o) => o instanceof Mesh).length;
    });
    expect(n).toBe(2);
  });

  it('keeps the count of lights when a machine takes the place of another between two lots', () => {
    const { scene } = room(),
      old = new PointLight(),
      next = new PointLight(0xff_ff_ff, 3);
    scene.add(new Group().add(old));
    const list = roomOf(scene, blacks, { n: 2 }),
      drawn: threeTypes.Object3D[] = [];
    old.parent?.removeFromParent();
    scene.add(new Group().add(next));
    drawLot(list, 1, () => {
      drawn.push(...scene.children.filter((o) => o instanceof PointLight));
      expect(next.intensity).toBe(0);
    });
    expect(drawn).toHaveLength(2);
    expect(drawn).toContain(next);
    expect(next.intensity).toBe(3);
  });
});

describe('glowOnly on a cheap mesh', () => {
  it('caps the glow through the Lambert, on the source; the undo gives it back', () => {
    const src = new MeshStandardMaterial({ emissive: new Color(0xff_00_00), emissiveIntensity: 2 });
    const mesh = new Mesh(new BoxGeometry(), src),
      scene = new Scene().add(new Group().add(mesh));
    const h = cheapMaterials(scene);
    assert.instanceOf(mesh.material, MeshLambertMaterial);
    const l = mesh.material;
    const room = roomOf(scene, blacks),
      back = glowOnly(room, room.lots.flat());
    expect(l.emissiveIntensity).toBeCloseTo(0.08, 6);
    expect(src.emissiveIntensity).toBeCloseTo(0.08, 6);
    back();
    expect(l.emissiveIntensity).toBe(2);
    expect(src.emissiveIntensity).toBe(2);
    h.undo();
  });
});
