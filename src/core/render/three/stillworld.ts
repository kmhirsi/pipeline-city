// The world matrices of a scene whose objects mostly stand still (Build my PC, docs/render/case.md "Build my PC's frame"). three composes
// every object's matrix and multiplies it with its parent's on every frame. `syncWorld` does the same work only for an object whose
// position, turn, scale or parent changed since its last call, and for what is under it. The result is the same as `updateMatrixWorld`.
// Use: `scene.matrixWorldAutoUpdate = false`, then `syncWorld(scene)` before each draw.
import { Object3D } from 'three';
import { enter, leave } from './flatdraw';

/** What `syncWorld` keeps on an object: the position, turn and scale of its last compose (10 numbers), its parent, and when it was last placed. */
interface Kept {
  _trs?: Float64Array;
  _in?: Object3D | null;
  _placed?: number;
  /** What is under it is left as it is (`restWorld`), and whether the object moved meanwhile. */
  _rests?: boolean;
  _behind?: boolean;
}

/**
 * What is under `o` draws nothing for a while (a machine whose far model stands for it), so `syncWorld` leaves it out: a maxed machine is some
 * 2,300 objects to look at on every frame. Once it is back (`on` false), the next sync brings all of it up to date.
 */
export function restWorld(o: Object3D & Kept, on: boolean): void {
  o._rests = on;
}

/** three's own update: an object that has another one does more than the matrices. */
// oxlint-disable-next-line typescript/unbound-method -- only compared with an object's method, never called
const OWN = Object3D.prototype.updateMatrixWorld;

/** Whether `o` still stands where it was composed from (`k`, see `Kept`). */
function unmoved(o: Object3D, k: Float64Array): boolean {
  const p = o.position,
    q = o.quaternion,
    s = o.scale;
  return (
    k[0] === p.x &&
    k[1] === p.y &&
    k[2] === p.z &&
    k[3] === q.x &&
    k[4] === q.y &&
    k[5] === q.z &&
    k[6] === q.w &&
    k[7] === s.x &&
    k[8] === s.y &&
    k[9] === s.z
  );
}

/**
 * three's own compose, which any code may call between two syncs (a part moved, measured and moved back). From another place than the kept
 * one it leaves another matrix behind, so the kept place counts no more.
 */
// oxlint-disable-next-line typescript/unbound-method -- called on the object
const ownCompose = Object3D.prototype.updateMatrix;
Object3D.prototype.updateMatrix = function updateMatrix(this: Object3D & Kept): void {
  ownCompose.call(this);
  const k = this._trs;
  if (k && !unmoved(this, k)) {
    k[0] = Number.NaN;
  }
};

/** Writes down in `k` where `o` stands. */
function keepPose(o: Object3D, k: Float64Array): void {
  const p = o.position,
    q = o.quaternion,
    s = o.scale;
  k[0] = p.x;
  k[1] = p.y;
  k[2] = p.z;
  k[3] = q.x;
  k[4] = q.y;
  k[5] = q.z;
  k[6] = q.w;
  k[7] = s.x;
  k[8] = s.y;
  k[9] = s.z;
}

/** Composes the matrix of `o` again if it moved since the last call. */
function compose(o: Object3D, kept: Kept): void {
  let k = kept._trs;
  if (!k) {
    k = new Float64Array(10);
    k[0] = Number.NaN;
    kept._trs = k;
  }
  if (!unmoved(o, k)) {
    o.updateMatrix(); // (it sets `matrixWorldNeedsUpdate`)
    keepPose(o, k);
  }
}

/** What is under a hidden object is looked at in one of so many syncs, and in the one that shows it: until then no one sees where it stands. */
const LOOK = 8;
let scans = 0;

/** Counts the world matrices that `syncWorld` wrote. */
let places = 0;

/** When `syncWorld` last wrote the world matrix of `o`: the same number, the same place (undefined: another update places it). */
export const placedAt = (o: Object3D & Kept): number | undefined => o._placed;

/** The world matrix of `o` from its parent's. */
function placeInWorld(o: Object3D & Kept): void {
  places += 1;
  o._placed = places;
  if (o.parent === null) {
    o.matrixWorld.copy(o.matrix);
  } else {
    o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
  }
}

/** Bring the world matrices under `o` up to date. `force`: the parent's world matrix changed. */
export function syncWorld(o: Object3D, force = false): void {
  // (a camera, a skinned mesh: its own update does more than the matrices)
  if (o.updateMatrixWorld === OWN) {
    syncTree(o, force);
  } else {
    const was = enter(o);
    o.updateMatrixWorld(force);
    leave(was);
  }
}

/**
 * Makes three's own update of `scene` (one in each `renderer.render` of it, and any call by hand) a `syncWorld`: every draw of the scene
 * (the picture, the window's mirror, the probe's faces) keeps the still objects' matrices, with no call to add before each.
 */
export function keepWorldStill(scene: Object3D): void {
  scene.updateMatrixWorld = (force?: boolean): void => {
    scans += 1;
    syncTree(scene, force === true);
  };
}

/** `syncWorld` for an object with three's own update (or the scene `keepWorldStill` took). */
function syncTree(o: Object3D, force: boolean): void {
  const kept: Object3D & Kept = o;
  if (o.matrixAutoUpdate) {
    compose(o, kept);
  } else {
    // a matrix written by hand: no cheap way to see a change, so it counts as changed (as it does under three's own update)
    o.matrixWorldNeedsUpdate = true;
  }
  // (an object put under another parent stands elsewhere with the same position)
  if (kept._in !== o.parent) {
    kept._in = o.parent;
    o.matrixWorldNeedsUpdate = true;
  }
  const moved = o.matrixWorldNeedsUpdate || force;
  if (moved) {
    if (o.matrixWorldAutoUpdate) {
      placeInWorld(o);
    }
    o.matrixWorldNeedsUpdate = false;
  }
  if (kept._rests === true) {
    kept._behind = moved || kept._behind === true;
    return;
  }
  const all = moved || kept._behind === true;
  if (kept._behind === true) {
    kept._behind = false;
  }
  if (!o.visible && !all && (o.id + scans) % LOOK !== 0) {
    return;
  }
  const was = enter(o);
  for (const c of o.children) {
    syncWorld(c, all);
  }
  leave(was);
}
