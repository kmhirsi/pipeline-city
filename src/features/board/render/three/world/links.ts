// The programs a change of the shown machine draws with (follow.ts): what a patch built new, and the see-through ones of the parts about to move.
// Only those are compiled. The machine is about 2000 meshes, and to compile it whole at the start of each motion held the frame for 50 ms.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { linked, startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { isLight, isMesh, materialsOf } from '@/core/render/three/nodes';

type Object3D = threeTypes.Object3D;

/** What draws: the renderer, the camera and the scene the machine stands in. */
interface Draw {
  renderer: threeTypes.WebGLRenderer;
  camera: threeTypes.Camera;
  scene: threeTypes.Scene;
}

/** The meshes whose programs a link has started, or that had them already. */
const known = new WeakSet<threeTypes.Mesh>();
/** The parts whose programs a link ahead of them started (`linkAhead`), with those programs. */
const ahead = new WeakMap<Object3D, compileTypes.Program[]>();
/** The machines a link has gone through: a mesh of theirs that is not `known` is new. */
const seen = new WeakSet<Object3D>();

/** The meshes under `root` that no link has gone through. In a machine not `seen` before, a mesh whose materials all draw already is not one. */
function newMeshes(r: threeTypes.WebGLRenderer, root: Object3D): threeTypes.Mesh[] {
  const first = !seen.has(root),
    out: threeTypes.Mesh[] = [];
  seen.add(root);
  root.traverse((o) => {
    if (!isMesh(o) || known.has(o)) {
      return;
    }
    known.add(o);
    if (!first || materialsOf(o).some((m) => !r.properties.has(m))) {
      out.push(o);
    }
  });
  return out;
}

/** Is one of these a light, or is there a light under it? */
const lit = (objs: readonly Object3D[]): boolean => objs.some((o) => isLight(o) || lit(o.children));

/**
 * As `changePrograms`, for parts that stand in the machine and are about to leave it (`objs`), a slice at a time: `run` starts their programs, and
 * `wait` holds the motion until all have started and linked. Null: a light among them, which changes every program (`changePrograms`).
 */
export function leavePrograms(
  draw: Draw,
  objs: readonly Object3D[],
): { run: Generator<void>; wait: compileTypes.Program[] } | null {
  if (lit(objs)) {
    return null;
  }
  let made = false;
  const run = function* run(): Generator<void> {
    yield* linkAhead(
      draw,
      objs.filter((o) => !linkedAhead(o)),
    );
    made = true;
  };
  const isReady = (): boolean => made && linked(objs.flatMap((o) => linkedAhead(o) ?? []));
  return { run: run(), wait: [{ isReady }] };
}

/** `objs` as the children of a group of their own, for a compile only: each stays in its own tree. */
function listed(objs: readonly Object3D[]): Group {
  const g = new Group();
  g.children = [...objs];
  return g;
}

/** The programs a link ahead started for the part `o` stands in, or null. */
function linkedAhead(o: Object3D): compileTypes.Program[] | null {
  for (let p: Object3D | null = o; p; p = p.parent) {
    const had = ahead.get(p);
    if (had) {
      return had;
    }
  }
  return null;
}

/** The meshes compiled between two yields of `linkAhead`. */
const CHUNK = 24;

/**
 * Starts the programs that parts built ahead (`Machine3D.prepared`) draw with once they stand in the machine, the see-through ones and the shadows' too,
 * some meshes at a time, and returns them. `changePrograms` then has only to wait for them. Not for a part with a light of its own: it changes every
 * lit program.
 */
export function* linkAhead(draw: Draw, roots: readonly Object3D[]): Generator<void, compileTypes.Program[]> {
  const { renderer, camera: cam, scene } = draw,
    all: compileTypes.Program[] = [];
  for (const root of roots.filter((o) => !lit([o]))) {
    const own: compileTypes.Program[] = [],
      meshes: threeTypes.Mesh[] = [];
    root.traverse((o) => {
      if (isMesh(o)) {
        meshes.push(o);
      }
    });
    for (let i = 0; i < meshes.length; i += CHUNK) {
      const some = meshes.slice(i, i + CHUNK);
      own.push(...startPrograms(renderer, listed(some), { cam, scene, fades: some, parts: true }));
      yield;
      own.push(...startShadowPrograms(renderer, scene, { cam, root: listed(some) }));
      yield;
    }
    for (const o of meshes) {
      known.add(o);
    }
    ahead.set(root, own);
    all.push(...own);
  }
  return all;
}

/**
 * Starts the programs of the meshes that are new under `m.root`, and the see-through ones of `objs`, the parts about to move (they fade:
 * `PartFade`), and of what is new under `m.fades`. The machine stays in the scene, whose lights light them. With a light under what is compiled
 * the machine is compiled whole, out of the scene, so that no light counts twice.
 */
export function changePrograms(
  { renderer, camera: cam, scene }: Draw,
  m: { root: Object3D; fades: readonly Object3D[] },
  objs: readonly Object3D[],
): compileTypes.Program[] {
  const made = newMeshes(renderer, m.root),
    waits = objs.flatMap((o) => linkedAhead(o) ?? []),
    rest = objs.filter((o) => !linkedAhead(o));
  if (lit(objs)) {
    scene.remove(m.root);
    const all = [
      ...startPrograms(renderer, m.root, { cam, scene, fades: [...m.fades, ...objs], parts: true }),
      ...startShadowPrograms(renderer, scene, { cam, root: m.root }),
    ];
    scene.add(m.root);
    return all;
  }
  const fading = new Set(m.fades),
    fades = made.filter((o) => {
      let p: Object3D | null = o;
      while (p && !fading.has(p)) {
        p = p.parent;
      }
      return p !== null;
    });
  if (made.length === 0 && rest.length === 0) {
    return waits;
  }
  const programs = [
    ...waits,
    ...startPrograms(renderer, listed([...made, ...rest]), { cam, scene, fades: [...fades, ...rest], parts: true }),
  ];
  return made.length === 0
    ? programs
    : [...programs, ...startShadowPrograms(renderer, scene, { cam, root: listed(made) })];
}
