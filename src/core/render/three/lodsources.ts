// What a model's stand-ins draw for (partlod.ts): the meshes that go in them, by size class and anchor, and what each hangs on.
import { Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { must } from '../must';
import { sizeClass } from './lodrules';
import type * as lodTypes from './lodrules';
import { standInKey } from './merge';
import { isInstancedMesh, isMesh } from './nodes';

const COPY = new Matrix4();

/** The world radius of a mesh: its geometry's sphere at its scale; for an instanced mesh, the radius of its largest copy. World matrices set. */
function worldRadius(m: threeTypes.Mesh): number {
  if (!m.geometry.boundingSphere) {
    m.geometry.computeBoundingSphere();
  }
  let copy = 1;
  if (isInstancedMesh(m)) {
    copy = 0;
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, COPY);
      copy = Math.max(copy, COPY.getMaxScaleOnAxis());
    }
  }
  return must(m.geometry.boundingSphere, 'bounding sphere').radius * m.matrixWorld.getMaxScaleOnAxis() * copy;
}

/**
 * The meshes under `root` that go in stand-ins. In: a shown mesh of a size class that can join a set (`standInKey`). Out: what is hidden now,
 * under `skip`, a moving subtree (`userData.spin`, `live`: a rotor, a held cable), an anchor that is a mesh itself, and a stand-in. A
 * cable's still rig (`userData.rig`) is in: the hand hides it while it holds the cable (the anchor is built again), and the owner builds
 * the anchor again when it builds the rig again (`Machine3D.setCable`).
 */
export function lodSources(root: threeTypes.Object3D, o: lodTypes.LodScope = {}): lodTypes.Source[] {
  const run = lodSourceSteps(root, o);
  for (let step = run.next(); ; step = run.next()) {
    if (step.done === true) {
      return step.value;
    }
  }
}

/** The meshes read between two yields of `lodSourceSteps`. */
const READ = 60;

/** `lodSources`, with a `yield` after each few meshes. */
export function* lodSourceSteps(root: threeTypes.Object3D, o: lodTypes.LodScope): Generator<void, lodTypes.Source[]> {
  const out: lodTypes.Source[] = [];
  for (const [i, { mesh, anchor }] of stillMeshes(root, o).entries()) {
    const cls = sizeClass(worldRadius(mesh)),
      key = cls < 0 ? null : standInKey(mesh);
    if (key !== null) {
      // (without the layers: they change with the draw, a part's as its stand-in draws)
      out.push({ mesh, anchor, cls, key: key.replaceAll(/\|\d+(?= \+ |$)/gu, '') });
    }
    if (i % READ === READ - 1) {
      yield;
    }
  }
  return out;
}

/** The meshes under `root` that show and stand still, each with its anchor. */
function stillMeshes(root: threeTypes.Object3D, o: lodTypes.LodScope): Omit<lodTypes.Source, 'cls' | 'key'>[] {
  root.updateWorldMatrix(true, true);
  const anchors = new Set(o.anchors),
    skip = new Set(o.skip),
    out: Omit<lodTypes.Source, 'cls' | 'key'>[] = [];
  const walk = (x: threeTypes.Object3D, anchor: threeTypes.Object3D, off: boolean): void => {
    const u = x.userData;
    if (!x.visible || u['spin'] === true || u['live'] === true || u['standIn'] === true) {
      return;
    }
    const own = x !== root && anchors.has(x),
      a = own ? x : anchor,
      left = own ? false : off || skip.has(x);
    if (!left && !own && x !== root && isMesh(x)) {
      out.push({ mesh: x, anchor: a });
    }
    for (const c of x.children) {
      walk(c, a, left);
    }
  };
  walk(root, root, false);
  return out;
}

/** How many meshes under `root` a camera on layer 0 draws: shown, with a shown material, on that layer. */
export function drawnMeshes(root: threeTypes.Object3D): number {
  let n = 0;
  root.traverseVisible((o) => {
    if (isMesh(o) && (o.layers.mask & 1) !== 0 && [o.material].flat().some((x) => x.visible)) {
      n++;
    }
  });
  return n;
}

/** Adds to `guards` each source and all over it, up to its anchor. */
export function addGuards(
  guards: Set<threeTypes.Object3D>,
  sources: readonly threeTypes.Object3D[],
  anchor: threeTypes.Object3D,
): void {
  for (const s of sources) {
    for (let p: threeTypes.Object3D | null = s; p && p !== anchor; p = p.parent) {
      guards.add(p);
    }
  }
}
