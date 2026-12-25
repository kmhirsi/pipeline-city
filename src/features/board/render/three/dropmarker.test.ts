// The snap preview of a dragged part (`DropMarker`), shared by the game's machine view and Build my PC's stage.
import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Scene } from 'three';
import { must } from '@/core/render/must';
import { snap } from '@/core/ui/testdata';
import { DropMarker } from './dropmarker';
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
