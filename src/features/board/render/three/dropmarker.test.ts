// The snap preview of a dragged part (`DropMarker`), shared by the game's machine view and Build my PC's stage.
import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Scene } from 'three';
import { must } from '@/core/render/must';
import { snap } from '@/core/ui/testdata';
import { basementPlan } from './basement3d';
import { DropMarker, markerRect } from './dropmarker';
import { slotRects } from './slots3d';

/** The green of the box in the scene. */
function greenOf(scene: Scene): number {
  const [box] = scene.children;
  if (!(box instanceof Mesh) || !(box.material instanceof MeshBasicMaterial)) {
    throw new TypeError('no box');
  }
  return box.material.color.g;
}

describe('the drop marker', () => {
  it('stands over the socket, and is one box however often it is asked', () => {
    const scene = new Scene(),
      m = new DropMarker(scene),
      s = snap(),
      r = must(slotRects(s).get('cpu0'), 'the CPU socket');
    m.over('dimm0', s);
    m.over('cpu0', s);
    m.over('cpu0', s);
    expect(scene.children).toHaveLength(1);
    const box = must(scene.children[0], 'the box');
    expect([box.position.x, box.scale.x, box.scale.y]).toStrictEqual([r.x + r.w / 2, r.w, r.h]);
  });

  it("stands over a place that is no socket: the router's on its shelf", () => {
    const scene = new Scene(),
      m = new DropMarker(scene);
    m.show({ x: 10, y: 20, w: 100, h: 40 }, 850);
    const box = must(scene.children[0], 'the box');
    expect(box.position.toArray()).toStrictEqual([60, -40, 850]);
    m.show(undefined, 850);
    expect(m.visible).toBe(false);
  });

  it('covers the place of a power supply, not the length of the basement', () => {
    const { x, y, w, h } = must(markerRect('atx0', snap()), 'the supply'),
      { psu } = basementPlan();
    expect([x, y, w, h]).toStrictEqual([psu.x, psu.y, psu.w, psu.h]);
  });

  it('gets darker as the eye opens, so it looks the same in a dark room', () => {
    const scene = new Scene(),
      m = new DropMarker(scene),
      seen = (exposure: number): number => {
        m.pulse(0, exposure);
        return greenOf(scene) * exposure;
      };
    m.over('dimm0', snap());
    expect(seen(8)).toBeCloseTo(seen(2), 6);
  });

  it('fades in and out, and slides from one socket to the next', () => {
    const scene = new Scene(),
      m = new DropMarker(scene),
      s = snap();
    m.pulse(0, 1);
    m.over('dimm0', s);
    const box = must(scene.children[0], 'the box'),
      from = box.position.x;
    for (const now of [50, 100, 150]) {
      m.pulse(now, 1);
    }
    m.over('cpu0', s);
    expect(box.position.x).toBe(from);
    m.pulse(200, 1);
    const r = must(slotRects(s).get('cpu0'), 'the CPU socket'),
      to = r.x + r.w / 2;
    expect(Math.abs(box.position.x - to)).toBeLessThan(Math.abs(from - to));
    m.over(null, s);
    expect(m.visible).toBe(true);
    for (const now of [250, 300, 350]) {
      m.pulse(now, 1);
    }
    expect(m.visible).toBe(false);
  });

  it('hides with no socket, with one that has no place of its own, and with the case shut', () => {
    const m = new DropMarker(new Scene()),
      s = snap();
    expect(m.visible).toBe(false);
    for (const [slot, at] of [
      [null, s],
      ['case', s],
      ['dimm0', null],
    ] as const) {
      m.over('dimm0', s);
      expect(m.visible).toBe(true);
      m.over(slot, at);
      expect(m.visible).toBe(false);
    }
  });
});
