// Sends the shapes of a tree to the graphics card before it is drawn (docs/render/load.md "The shapes go ahead"). A first draw sends them all: 400 MB with a late
// save, and the page waits while the GPU process copies them. Sent as soon as a part of the world is built, they are copied while the page builds the next one.
import { Camera, Group, Mesh, MeshBasicMaterial } from 'three';
import type * as threeTypes from 'three';
import { isMesh } from './nodes';

/** The bytes of a step. */
const STEP = 4e6;

/** The shapes that were sent, or drawn. */
const sent = new WeakSet<threeTypes.BufferGeometry>();

/** What stands for each shape: three sends a shape as it lists what to draw, and this draws nothing. */
const blank = new MeshBasicMaterial();
blank.visible = false;
const eye = new Camera();

const bytesOf = (g: threeTypes.BufferGeometry): number =>
  Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0);

/** The shapes that `root` shows and that were not sent yet. */
function newShapes(root: threeTypes.Object3D): threeTypes.BufferGeometry[] {
  const out: threeTypes.BufferGeometry[] = [];
  root.traverseVisible((o) => {
    if (isMesh(o) && !sent.has(o.geometry)) {
      sent.add(o.geometry);
      out.push(o.geometry);
    }
  });
  return out;
}

/** Sends these: a draw of nothing. */
function send(r: threeTypes.WebGLRenderer, shapes: readonly threeTypes.BufferGeometry[]): void {
  const all = new Group(),
    { autoClear, shadowMap } = r,
    { autoUpdate, needsUpdate } = shadowMap;
  for (const g of shapes) {
    const m = new Mesh(g, blank);
    m.frustumCulled = false;
    all.add(m);
  }
  r.autoClear = false;
  shadowMap.autoUpdate = false;
  shadowMap.needsUpdate = false;
  try {
    r.render(all, eye);
  } finally {
    r.autoClear = autoClear;
    shadowMap.autoUpdate = autoUpdate;
    shadowMap.needsUpdate = needsUpdate;
  }
}

/** Sends the shapes under `root`, a `yield` after each `STEP`. They must be done: a change after this is sent again. */
export function* uploadSteps(r: threeTypes.WebGLRenderer, root: threeTypes.Object3D): Generator<void> {
  let some: threeTypes.BufferGeometry[] = [],
    bytes = 0;
  for (const g of newShapes(root)) {
    some.push(g);
    bytes += bytesOf(g);
    if (bytes > STEP) {
      send(r, some);
      some = [];
      bytes = 0;
      yield;
    }
  }
  if (some.length > 0) {
    send(r, some);
  }
}

/** The same, the page's `turn` after each step. */
export async function uploadInTurns(
  r: threeTypes.WebGLRenderer,
  root: threeTypes.Object3D,
  turn: () => Promise<unknown>,
): Promise<void> {
  for (const _step of uploadSteps(r, root)) {
    // oxlint-disable-next-line no-await-in-loop -- one step each turn, in sequence
    await turn();
  }
}
