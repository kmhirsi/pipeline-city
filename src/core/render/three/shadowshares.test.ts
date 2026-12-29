// The still pictures drawn a share a frame: whatever moves, comes and goes, each map ends as the one a full redraw makes, and no frame draws much.
import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { UNDRAWN } from './pick';
import { drawsOwnMap } from './shadowreach';
import { mark } from './shadowpictures.testkit';
import { Rig, box } from './shadowshares.testkit';

describe('the still pictures', () => {
  it('take what comes into view and what is gone, a share a frame', () => {
    const rig = new Rig(600);
    rig.hide(300);
    rig.scene.add(...Array.from({ length: 300 }, (_, i) => box(i % 5)));
    expect(rig.rest()).toBeLessThan(300);
    expect(rig.right).toBe(true);
  });
  it('take a caster that only comes into view without a new picture', () => {
    const rig = new Rig(600);
    rig.scene.add(box(3));
    rig.frame();
    expect(rig.frame()).toBeLessThan(10);
    expect(rig.right).toBe(true);
  });
  it('hold a caster that moves at both places until the next picture is whole', () => {
    const rig = new Rig(600, 1),
      m = rig.part(0),
      was = mark(m);
    m.position.x = 9;
    rig.frames(2);
    expect([rig.shows(was), rig.shows(mark(m))]).toStrictEqual([true, true]);
    rig.rest();
    expect(rig.right).toBe(true);
    expect(rig.shows(was)).toBe(false);
  });
  it('have the door over them where it is on every frame, also while the next one is under way', () => {
    const rig = new Rig(600);
    rig.hide(200);
    rig.frame();
    for (let i = 0; i < 12; i++) {
      rig.door.position.x = i;
      rig.frame(); // (its scan sees the step)
      const at = mark(rig.door);
      rig.frame();
      expect(rig.shows(at)).toBe(true);
    }
  });
  it('keep a caster in the map when it stands still again', () => {
    const rig = new Rig(40),
      m = rig.part(0);
    m.position.x = 9;
    rig.frames(2);
    for (let i = 0; i < 100; i++) {
      rig.frame();
      expect(rig.shows(mark(m))).toBe(true);
    }
  });
  it('hold a part or its stand-in when they change places while the picture is drawn', () => {
    const rig = new Rig(500, 1),
      part = rig.part(499),
      standIn = box(3);
    standIn.layers.set(UNDRAWN);
    rig.scene.add(standIn);
    rig.rest();
    rig.hide(1); // (the next picture)
    rig.frames(2);
    part.layers.set(UNDRAWN);
    standIn.layers.set(0);
    rig.rest();
    expect([part, standIn].map((m) => rig.shows(mark(m)))).toContain(true);
  });
  it('are of the new place once a light is moved, and its map stays until then', () => {
    const rig = new Rig(600, 1),
      { matrix } = rig.lamp.shadow,
      was = matrix.clone();
    rig.lamp.position.x = 4;
    rig.lamp.shadow.needsUpdate = true;
    rig.frame();
    expect(matrix.equals(was)).toBe(true);
    expect(rig.cache.pending).toBe(true);
    rig.rest();
    expect(rig.right).toBe(true);
  });
  it('wait for a light that is out, and ask for no frame meanwhile', () => {
    const rig = new Rig(300, 1);
    rig.lamp.intensity = 0;
    rig.hide(100);
    rig.frames(100);
    expect(rig.cache.pending).toBe(false);
    rig.lamp.intensity = 1;
    rig.rest();
    expect(rig.right).toBe(true);
  });
  it('are not made for a light whose owner draws its map', () => {
    const rig = new Rig(20, 1);
    drawsOwnMap(rig.lamp);
    rig.scene.add(box(2));
    rig.frame();
    rig.lamp.shadow.needsUpdate = true;
    expect(rig.frame()).toBe(22);
  });
  it.each([7, 21, 99])('end as a full redraw makes them, whatever happens (%i)', (start) => {
    let seed = start;
    const dice = (n: number): number => (seed = (seed * 16_807) % 2_147_483_647) % n,
      rig = new Rig(400, 3),
      { scene, door, lights } = rig,
      group = new Group();
    scene.add(group);
    /** One thing that happens to a part or the door (for the most part, none). */
    const act = (): void => {
      const m = rig.part(dice(400));
      const acts = [
        () => (m.visible = !m.visible),
        () => (m.position.x = dice(9)),
        () => group.add(m),
        () => (group.visible = !group.visible),
        () => (door.position.x = dice(9)),
        () => m.removeFromParent(),
        () => scene.add(m),
      ];
      acts[dice(12)]?.();
    };
    for (let i = 0; i < 180; i++) {
      act();
      for (const l of lights.slice(dice(60))) {
        l.intensity = 1 - l.intensity;
      }
      rig.frame();
    }
    for (const l of lights) {
      l.intensity = 1;
    }
    rig.rest();
    expect(rig.right).toBe(true);
  });
});
