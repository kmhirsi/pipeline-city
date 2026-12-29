// One walk for a draw: what three and the shadows' scan read from the lists is what they would find in the tree.
import { describe, expect, it } from 'vitest';
import { Group, Mesh, PerspectiveCamera, PointLight, Scene } from 'three';
import type * as threeTypes from 'three';
import { castIn, drawFlat } from './flatdraw';
import { keepWorldStill } from './stillworld';

const named = <T extends threeTypes.Object3D>(o: T, name: string, ...under: threeTypes.Object3D[]): T => {
  o.name = name;
  for (const c of under) {
    o.add(c);
  }
  return o;
};

/** What three's walk pushes, with the order that the nearest group gives. */
function pushed(o: threeTypes.Object3D, order = 0): string[] {
  if (!o.visible) {
    return [];
  }
  const mine = o instanceof Group ? o.renderOrder : order,
    own = o instanceof Mesh || o instanceof PointLight ? [`${o.name} ${mine}`] : [];
  return [...own, ...o.children.flatMap((c) => pushed(c, mine))];
}

/** three calls it after its walk for the matrices. The renderer is of no use to the scene's own. */
function beforeDraw(scene: threeTypes.Scene, cam: threeTypes.Camera): void {
  const before: (...of: never[]) => void = scene.onBeforeRender.bind(scene);
  Reflect.apply(before, null, [null, scene, cam]);
}

/** A scene with groups in groups, a hidden one, one with an order of its own, a mesh with one under it, a light, a spinning part and a mover. */
function rig() {
  const caster = named(new Mesh(), 'caster'),
    blade = named(new Mesh(), 'blade'),
    fan = named(new Group(), 'fan', blade),
    door = named(new Group(), 'door', named(new Mesh(), 'pane')),
    hidden = named(new Group(), 'hidden', named(new Mesh(), 'inside')),
    plain = named(new Group(), 'plain', named(new Mesh(), 'rim')),
    late = named(new Group(), 'late', named(new Mesh(), 'glass'), plain),
    lid = named(new Mesh(), 'lid', named(new Mesh(), 'screw')),
    inner = named(new Group(), 'inner', fan, lid),
    outer = named(new Group(), 'outer', caster, inner),
    lamp = named(new PointLight(), 'lamp'),
    scene = named(new Scene(), 'scene', outer, hidden, late, door, lamp);
  caster.castShadow = true;
  blade.castShadow = true;
  fan.userData['spin'] = true;
  door.userData['mover'] = true;
  hidden.visible = false;
  late.renderOrder = 3;
  const camera = new PerspectiveCamera();
  keepWorldStill(scene);
  const { children } = scene;
  drawFlat(scene);
  /** A draw as three makes it. Returns what its walk pushes, and whether the scene has its own children after it. */
  const draw = (cam = camera): { found: string[]; own: boolean } => {
    scene.updateMatrixWorld();
    beforeDraw(scene, cam);
    const found = pushed(scene);
    return { found, own: scene.children === children };
  };
  return { scene, children, hidden, camera, draw };
}

describe('a flat draw', () => {
  it('finds what the tree holds, in its order, and gives the tree back after the walk', () => {
    const { scene, draw } = rig(),
      tree = pushed(scene);
    expect(tree).toHaveLength(8);
    expect(draw()).toStrictEqual({ found: tree, own: true });
  });
  it('follows what shows, hides, comes and goes', () => {
    const { scene, hidden, draw } = rig();
    draw();
    hidden.visible = true;
    expect(draw().found).toStrictEqual(pushed(scene));
    expect(draw().found).toContain('inside 0');
    hidden.removeFromParent();
    scene.add(named(new Mesh(), 'new'));
    expect(draw().found).toStrictEqual(pushed(scene));
  });
  it('leaves the scene as it is when its matrices are asked for by hand', () => {
    const { scene, children } = rig();
    scene.updateMatrixWorld();
    expect(scene.children).toBe(children);
  });
  it('keeps for each camera what the scan of the shadows looks at: a spinning part for all that is under it', () => {
    const { scene, hidden, camera, draw } = rig();
    expect(castIn(scene, camera)).toBeUndefined();
    draw();
    hidden.visible = true;
    draw(new PerspectiveCamera());
    expect(castIn(scene, camera)?.map((o) => o.name)).toStrictEqual(['caster', 'fan', 'door']);
  });
});
