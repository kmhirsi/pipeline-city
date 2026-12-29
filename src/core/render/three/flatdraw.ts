// A draw of a scene that mostly stands still, with one walk over its tree (docs/render/three.md "The scene pass on the CPU"). three walks all of
// it for the world matrices, and again for what to draw; the shadows' scan was a third walk. The room and its PCs are some 5,000 objects, a third
// of them groups and a quarter hidden. Here the first walk (`syncWorld`) writes down what shows, and the other two read the lists: three's own walk
// takes the list for the scene's children. What is drawn is the same, in the same order.
import { Object3D } from 'three';
import type * as threeTypes from 'three';

/** The lists that the walk fills: what three draws (`SHOWN`), what the shadows' scan looks at (`CASTING`). */
const SHOWN = 1,
  CASTING = 2;
let open = 0;
/** What three draws, lights included. An object that has some under it, or a group with an order of its own, stands for all of it. */
let shown: Object3D[] = [];
/** The casters, what always moves, and each spinning part for all that is under it. */
let casting: Object3D[] = [];

/** `userData` keys of what the shadow cache keeps out of its pictures (`shadowcasters.ts`). */
interface Marked {
  spin?: unknown;
  mover?: unknown;
}

/** Draws nothing itself, and gives what is under it no order. */
const isPlain = (o: Object3D): boolean =>
  o.renderOrder === 0 && (o.type === 'Group' || o.type === 'Object3D' || o.type === 'Scene');

/** The walk is at `o`: writes it down. Give the answer to `leave` after what is under `o`. */
export function enter(o: Object3D): number {
  const was = open;
  if (was === 0) {
    return 0;
  }
  if (!o.visible) {
    open = 0;
    return was;
  }
  if ((open & SHOWN) !== 0 && !isPlain(o)) {
    shown.push(o);
    open -= SHOWN;
  }
  if ((open & CASTING) !== 0) {
    const { spin, mover }: Marked = o.userData;
    if (o.castShadow || spin === true || mover === true) {
      casting.push(o);
    }
    open -= spin === true ? CASTING : 0;
  }
  return was;
}

/** The walk has been under the object that gave `was`. */
export function leave(was: number): void {
  open = was;
}

/** A scene whose children are the list now, and its own ones. */
let swapped: { scene: Object3D; children: Object3D[] } | null = null;

/** The scene has its own children again. */
function giveBack(): void {
  if (swapped) {
    swapped.scene.children = swapped.children;
    swapped = null;
  }
}

/**
 * The first of the list, never drawn. three reads a scene's children once, then asks each whether it shows: once it asks this one, it holds the
 * list, and the scene takes its own children back. So no code but that walk meets the list, whatever else is hooked into the draw.
 */
const first = Object.defineProperty(new Object3D(), 'visible', {
  get: () => {
    giveBack();
    return false;
  },
});

/** Runs `walk`, which calls `enter` and `leave` at each object. Returns what it wrote down. */
function list(walk: () => void): { shown: Object3D[]; casting: Object3D[] } {
  shown = [first];
  casting = [];
  open = SHOWN + CASTING;
  try {
    walk();
  } finally {
    open = 0;
  }
  return { shown, casting };
}

/** What the last draw of a scene with a camera wrote down for the shadows' scan. */
const casts = new WeakMap<Object3D, WeakMap<threeTypes.Camera, readonly Object3D[]>>();

/** What cast a shadow, spun or always moves in the last draw of `scene` with `camera` (undefined: there was none), in the tree's order. */
export const castIn = (scene: Object3D, camera: threeTypes.Camera): readonly Object3D[] | undefined =>
  casts.get(scene)?.get(camera);

/** Makes each draw of `scene` one walk: the scene's own update of its matrices, which calls `enter` and `leave`. */
export function drawFlat(scene: Object3D): void {
  const sync = scene.updateMatrixWorld.bind(scene),
    byCamera = new WeakMap<threeTypes.Camera, readonly Object3D[]>();
  let lists: ReturnType<typeof list> | null = null;
  casts.set(scene, byCamera);
  scene.updateMatrixWorld = (force?: boolean): void => {
    lists = list(() => {
      sync(force);
    });
  };
  // (three calls it between its two walks)
  scene.onBeforeRender = (_r, _s, camera): void => {
    // (a draw that keeps the matrices has a tree of its own: `drawLot`)
    if (lists && scene.matrixWorldAutoUpdate) {
      byCamera.set(camera, lists.casting);
      swapped = { scene, children: scene.children };
      scene.children = lists.shown;
    }
    lists = null;
  };
}
