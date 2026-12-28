// The programs of a whole scene, started a slice at a time (docs/render/load.md). A program's text is 100 kB, and the browser takes about eight of them
// before the page waits for the GPU process: the first picture's programs in one go held the page for up to 4 s.
import { Object3D } from 'three';
import type * as threeTypes from 'three';
import { startPrograms } from './compile';
import type * as compileTypes from './compile';
import { materialsOf } from './nodes';

/** The nodes of a slice: most share their programs, so a slice starts a few. */
const CHUNK = 120;

/** The nodes `objs` for a compile, each without what stands under it (a light there would count twice): none leaves its own tree. */
class Listed extends Object3D {
  constructor(private readonly objs: readonly Object3D[]) {
    super();
    // (three looks for lights in what is visible here: the scene's are all)
    this.visible = false;
  }

  override traverse(visit: (o: Object3D) => unknown): void {
    for (const o of this.objs) {
      visit(o);
    }
  }
}

/** What draws under `roots`. */
function drawnUnder(roots: readonly Object3D[]): Set<Object3D> {
  const out = new Set<Object3D>();
  for (const root of roots) {
    root.traverse((o) => {
      if (materialsOf(o).length > 0) {
        out.add(o);
      }
    });
  }
  return out;
}

/**
 * As `startPrograms` for `roots`, which stand in `scene`, a `yield` after each slice: the programs of each go to `add`. The scene must stay as it is until
 * the end: a light that comes or goes makes every lit program again.
 */
export function* startSlices(
  r: threeTypes.WebGLRenderer,
  { scene, cam, roots = [scene], fades = [] }: SliceOptions,
  add: (programs: compileTypes.Program[]) => void,
): Generator<void> {
  const all = [...drawnUnder(roots)],
    fading = drawnUnder(fades);
  for (let i = 0; i < all.length; i += CHUNK) {
    const some = all.slice(i, i + CHUNK),
      fade = new Listed(some.filter((o) => fading.has(o))),
      made = startPrograms(r, new Listed(some), { cam, scene, fades: [fade] });
    add(made);
    yield;
  }
}

/** What `startSlices` takes: as `startPrograms`, and the part of the scene to go through (none: all of it). */
interface SliceOptions {
  scene: threeTypes.Scene;
  cam: threeTypes.Camera;
  roots?: readonly Object3D[];
  fades?: readonly Object3D[];
}
