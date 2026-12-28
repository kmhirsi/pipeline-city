import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, Scene } from 'three';
import type * as threeTypes from 'three';
import { describe, expect, it } from 'vitest';
import { CasterScan } from './shadowcasters';
import { LightReach } from './shadowreach';
import { keepWorldStill } from './stillworld';

/** A scene as the game keeps it, with two casters in a group and three copies in one mesh. */
function stage() {
  const scene = new Scene(),
    group = new Group(),
    box = new BoxGeometry(),
    a = new Mesh(box),
    b = new Mesh(box),
    copies = new InstancedMesh(box, undefined, 3),
    scan = new CasterScan(new LightReach()),
    movers = new Set<threeTypes.Object3D>();
  keepWorldStill(scene);
  for (const m of [a, b, copies]) {
    m.castShadow = true;
  }
  group.add(a, b);
  scene.add(group, copies);
  /** What changed since the last frame. */
  const frame = () => {
    scene.updateMatrixWorld();
    return scan.changes(scene, movers);
  };
  return { scene, group, a, b, copies, movers, frame };
}
const STILL = { fresh: [], stale: false },
  CAME = { fresh: [], stale: true };

describe('the casters that changed since the last frame', () => {
  it('are none that moved at first, only new still ones, and none while they stand', () => {
    const { frame } = stage();
    expect(frame()).toStrictEqual(CAME);
    expect(frame()).toStrictEqual(STILL);
  });

  it('are movers at once when they come into view under one: no still picture is out of date', () => {
    const { group, a, movers, frame } = stage();
    a.visible = false;
    movers.add(group);
    frame();
    a.visible = true;
    expect(frame()).toStrictEqual({ fresh: [a], stale: false });
  });

  it('are the ones that moved, with their parent, their copies or their shape', () => {
    const { group, a, b, copies, frame } = stage();
    frame();
    a.position.x = 1;
    expect(frame().fresh).toStrictEqual([a]);
    group.position.y = 2;
    expect(frame().fresh).toStrictEqual([a, b]);
    copies.setMatrixAt(1, new Matrix4().makeTranslation(1, 0, 0));
    copies.instanceMatrix.needsUpdate = true;
    expect(frame().fresh).toStrictEqual([copies]);
    b.geometry = new BoxGeometry(2, 2, 2);
    expect(frame().fresh).toStrictEqual([b]);
    expect(frame()).toStrictEqual(STILL);
  });

  it('are none when a frame places every object again where it was', () => {
    const { scene, frame } = stage();
    frame();
    scene.updateMatrixWorld(true);
    expect(frame()).toStrictEqual(STILL);
  });

  it('say so when one is gone from view, and find it again when it is back', () => {
    const { group, a, b, frame } = stage();
    frame();
    b.visible = false;
    expect(frame()).toStrictEqual({ fresh: [], stale: true });
    expect(frame()).toStrictEqual(STILL);
    group.remove(a);
    b.visible = true;
    expect(frame()).toStrictEqual(CAME);
    b.position.x = 1;
    expect(frame()).toStrictEqual({ fresh: [b], stale: false });
  });

  it('are the one whose vertices move, on every frame', () => {
    const { a, frame } = stage();
    a.userData['live'] = true;
    frame();
    expect(frame().fresh).toStrictEqual([a]);
  });
});
