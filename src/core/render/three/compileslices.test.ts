import { assert, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Light, Mesh, MeshStandardMaterial, PerspectiveCamera, PointLight, Scene } from 'three';
import type * as threeTypes from 'three';
import { startSlices } from './compileslices';
import { materialsOf } from './nodes';

const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer =>
  typeof x === 'object' && x !== null && 'properties' in x;

/** One compile: the scene that lights it, the materials it took and which of them were see-through, and the lights under what it was given. */
interface Compiled {
  scene: unknown;
  materials: threeTypes.Material[];
  clear: threeTypes.Material[];
  lights: number;
}

/** A renderer that notes each compile; each material has a program of its own. */
function rig(): { r: threeTypes.WebGLRenderer; seen: Compiled[] } {
  const seen: Compiled[] = [];
  const r = {
    getRenderTarget: () => null,
    setRenderTarget: vi.fn<(t: unknown) => void>(),
    compile: (root: threeTypes.Object3D, _cam: unknown, scene: unknown) => {
      const materials: threeTypes.Material[] = [];
      let lights = 0;
      root.traverse((o) => {
        materials.push(...materialsOf(o));
        lights += o instanceof Light ? 1 : 0;
      });
      seen.push({ scene, materials, clear: materials.filter((m) => m.transparent), lights });
      return new Set(materials);
    },
    properties: { get: (m: threeTypes.Material) => ({ currentProgram: { isReady: () => true, of: m } }) },
  };
  assert(isRenderer(r));
  return { r, seen };
}

/** A scene of `n` meshes, each the child of the one before, and a lamp under the last. */
function chain(n: number): { scene: Scene; meshes: Mesh[] } {
  const scene = new Scene(),
    box = new BoxGeometry(),
    meshes = Array.from({ length: n }, () => new Mesh(box, new MeshStandardMaterial()));
  let at: threeTypes.Object3D = scene;
  for (const m of meshes) {
    at.add(m);
    at = m;
  }
  at.add(new PointLight());
  return { scene, meshes };
}

describe('the programs of a scene, a slice at a time', () => {
  it('each material once, lit by the scene, with no light of its own', () => {
    const { r, seen } = rig(),
      { scene, meshes } = chain(300),
      programs: unknown[] = [];
    const steps = [
      ...startSlices(r, { scene, cam: new PerspectiveCamera() }, (made) => {
        programs.push(...made);
      }),
    ];
    expect(steps).toHaveLength(3);
    expect(seen.flatMap((c) => c.materials)).toStrictEqual(meshes.flatMap((m) => m.material));
    expect(new Set(seen.map((c) => c.scene))).toStrictEqual(new Set([scene]));
    expect(seen.reduce((sum, c) => sum + c.lights, 0)).toBe(0);
    expect(programs).toHaveLength(300);
    expect(meshes[0]?.children).toStrictEqual([meshes[1]]);
  });

  it('the parts that fade see-through too, and whole again after', () => {
    const { r, seen } = rig(),
      { scene, meshes } = chain(4),
      lid = meshes.slice(3),
      add = vi.fn<(made: unknown) => void>();
    const steps = [...startSlices(r, { scene, cam: new PerspectiveCamera(), fades: lid }, add)];
    expect(steps).toHaveLength(1);
    expect(seen.map((c) => c.clear)).toStrictEqual([[], lid.map((m) => m.material)]);
    expect(lid.flatMap((m) => materialsOf(m)).map((x) => x.transparent)).toStrictEqual([false]);
  });
});
