// The programs of a swap of the board or the case (`shellbuild.ts`), started a few meshes at a time while the old machine shows: the see-through ones
// of what lifts out, and all those of the new machine and the new room, lit as they will stand. Each kind of draw is compiled once: a compile
// of all the 2000 meshes held the page for two seconds.
import { Group, Scene } from 'three';
import type * as threeTypes from 'three';
import { programDone, startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { LINK_MAX_MS, prime, whenLinked } from '@/core/render/three/linkwait';
import { isMesh, materialsOf } from '@/core/render/three/nodes';
import type { Room3D } from '@/features/room/render/three/room3d';
import type { Machine3D } from '../machine3d';
import { sliced } from '../machine/slices';
import type { ComingPc } from './pcs';
import type { Aside, ShellBuild } from './shellaside';
import type { Stage } from './stage';

type Object3D = threeTypes.Object3D;
type Program = compileTypes.Program;

/** The meshes one step compiles. */
const STEP = 8;

/** What moves in a swap: the whole machine as one piece, or the board with its parts. */
export const movesOf = (m: Machine3D, whole: boolean): Object3D[] =>
  whole ? [...m.caseRoots, ...m.boardRoots(), m.wires] : m.boardRoots();

/** What a program is made for, as three keys it: the material, the geometry's inputs and the copies. */
function lookOf(o: threeTypes.Mesh, m: threeTypes.Material): string {
  const copies = 'isInstancedMesh' in o ? `copies ${'instanceColor' in o && Boolean(o.instanceColor)}` : '';
  return `${m.uuid}|${copies}|${Object.keys(o.geometry.attributes).join(',')}`;
}

/** One mesh of each look under `roots` that `seen` has not. */
function looks(roots: readonly Object3D[], seen: Set<string>): threeTypes.Mesh[] {
  const out: threeTypes.Mesh[] = [];
  for (const r of roots) {
    r.traverse((o) => {
      if (!isMesh(o)) {
        return;
      }
      const fresh = materialsOf(o)
        .map((m) => lookOf(o, m))
        .filter((k) => !seen.has(k));
      if (fresh.length > 0) {
        for (const k of fresh) {
          seen.add(k);
        }
        out.push(o);
      }
    });
  }
  return out;
}

/** What the steps compile for: the stage, the scene whose lights light the meshes, and the list the programs go to. */
interface Into {
  stage: Stage;
  scene: Scene;
  out: Program[];
}

/** The meshes `list`, a step at a time; `fade`: their see-through programs too, as a part's that fades (`PartFade`). */
function* compiled({ stage, scene, out }: Into, list: readonly threeTypes.Mesh[], fade: boolean): Generator<void> {
  for (let i = 0; i < list.length; i += STEP) {
    const some = list.slice(i, i + STEP),
      g = new Group();
    // (each mesh stays in its own tree: only this group's list names it)
    g.children = some;
    out.push(...startPrograms(stage.renderer, g, { cam: stage.camera, scene, fades: fade ? some : [], parts: fade }));
    yield;
  }
}

/** The scene as it will stand with `roots` in it: its light from around, and their lamps. */
function standing(stage: Stage, roots: readonly Object3D[]): Scene {
  const s = new Scene();
  s.environment = stage.scene.environment;
  s.fog = stage.scene.fog;
  s.children = [...roots];
  return s;
}

/** The two machines of a swap and the rooms they stand in (the same room for a new board). */
export interface Swap {
  whole: boolean;
  /** The machine that plays its way out, or null: a game that starts shows at once (`gameload.ts`). */
  shown: Machine3D | null;
  next: Machine3D;
  room: Room3D;
  /** Is `room` a new one? */
  fresh: boolean;
}

/** The programs of the swap start to link, into `out`; a `yield` at each point where the page may have its turn. */
function* linkSteps(stage: Stage, s: Swap, out: Program[]): Generator<void> {
  const { whole, shown, next, room, fresh } = s,
    now = { stage, scene: stage.scene, out },
    then = { stage, scene: standing(stage, [room.root, next.root]), out };
  if (shown) {
    yield* compiled(now, looks([...movesOf(shown, whole), shown.wires], new Set()), true);
  }
  const seen = new Set<string>(),
    moves = shown ? [...movesOf(next, whole), next.wires] : [];
  yield* compiled(then, looks([...moves, ...next.fades], seen), true);
  yield* compiled(then, looks([next.root], seen), false);
  if (fresh) {
    yield* compiled(then, looks([room.root], seen), false);
    out.push(...room.startPrograms(stage.renderer, then.scene));
    yield;
  }
  out.push(...startShadowPrograms(stage.renderer, then.scene, { cam: stage.camera }));
}

/** What comes to stand beside the PC in focus: the other PC with its lines through the room, and what fades of it. */
interface Beside {
  roots: readonly Object3D[];
  fades: readonly Object3D[];
}

/** The programs of a PC that comes to stand beside the one in focus (`pcbuild.ts`), into `out`: it has no lights of its own, so most are linked. */
function* besideSteps(stage: Stage, { roots, fades }: Beside, out: Program[]): Generator<void> {
  const into = { stage, scene: stage.scene, out },
    seen = new Set<string>();
  yield* compiled(into, looks(fades, seen), true);
  yield* compiled(into, looks(roots, seen), false);
  for (const root of roots) {
    yield;
    out.push(...startShadowPrograms(stage.renderer, stage.scene, { cam: stage.camera, root }));
  }
}

/** Each program's first use, a few at a time: at the first draw each would wait for the uploads of the whole scene (`prime`). */
function* used(programs: readonly Program[]): Generator<void> {
  const left = [...programs];
  while (!prime(left, 1)) {
    yield;
  }
}

/** What is built aside, with the programs it draws by. */
type Linked = ComingPc | ShellBuild;

/** How many programs a game that starts leaves to the driver at once, and how often it looks (ms). */
const AT_ONCE = 16;
const LOOK_MS = 8;

/**
 * Slices that start no more programs while the driver links `AT_ONCE`. Its threads come before the page's: with a whole room's programs on every core,
 * the page stood still for 0.4 s. The game shows about 0.5 s later for it. After `LINK_MAX_MS` nothing waits (a driver that does not answer).
 */
function paced<B extends Linked>({ b, slices }: Aside<B>): Aside['slices'] {
  const { slice: turn, stop } = slices,
    end = performance.now() + LINK_MAX_MS;
  const links = async (): Promise<void> => {
    await turn();
    if (!stop() && performance.now() < end && b.programs.filter((p) => !programDone(p)).length >= AT_ONCE) {
      await new Promise((resolve) => {
        setTimeout(resolve, LOOK_MS);
      });
      await links();
    }
  };
  return { ...slices, slice: links, budget: 0 };
}

/** The programs that `steps` starts link, on the driver's threads, and have their first use. False: the build is off (`dropBuild`). */
async function link<B extends Linked>(
  aside: Aside<B>,
  steps: Generator<void>,
  slices = aside.slices,
): Promise<boolean> {
  const { programs } = aside.b;
  if (!(await sliced(steps, slices))) {
    return false;
  }
  aside.back();
  // (one that does not link in `LINK_MAX_MS` links at its first draw)
  await Promise.race([
    whenLinked(programs, undefined, 50),
    new Promise((resolve) => {
      setTimeout(resolve, LINK_MAX_MS);
    }),
  ]);
  return !aside.off && sliced(used(programs.filter((p) => programDone(p))), aside.slices);
}

/** The programs of the swap `s`. */
export const linkShell = async (stage: Stage, aside: Aside, s: Swap): Promise<boolean> =>
  link(aside, linkSteps(stage, s, aside.b.programs), s.shown ? aside.slices : paced(aside));

/** The programs of another PC, `what` comes with it. */
export const linkBeside = async (stage: Stage, aside: Aside<ComingPc>, what: Beside): Promise<boolean> =>
  link(aside, besideSteps(stage, what, aside.b.programs));
