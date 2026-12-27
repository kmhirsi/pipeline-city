// The parts of the next patch that are built before it (`ahead.ts`): each stands here, merged, until `addPart` takes it.
import { bury } from './bury';
import { keyOf } from './keys';
import { ownBox } from './own-box';
import type { DeviceSnap, MachineParts, Object3D, PartBuild, RopeSolid } from './types';

/** A part built ahead: its build, its roots merged, and the boxes the cables go round, taken before the merge. */
export interface Ready {
  id: string;
  build: PartBuild;
  solids: Map<Object3D, RopeSolid>;
}

const all = new WeakMap<object, Map<string, Ready>>();

export function stash(m: MachineParts, d: DeviceSnap, r: Omit<Ready, 'id'>): void {
  const own = all.get(m) ?? new Map<string, Ready>();
  all.set(m, own);
  own.set(keyOf(d), { id: d.id, ...r });
}

/** The part `d` as it was built ahead, or null: it is the caller's from now on. */
export function takeReady(m: MachineParts, d: DeviceSnap): Ready | null {
  const own = all.get(m),
    r = own?.get(keyOf(d));
  if (r?.id !== d.id) {
    return null;
  }
  own?.delete(keyOf(d));
  return r;
}

/** The roots of the parts that stand ready. */
export const readyRoots = (m: MachineParts): Object3D[] =>
  [...(all.get(m)?.values() ?? [])].flatMap((r) => r.build.roots);

/** The parts nothing took go (another change came). */
export function dropReady(m: MachineParts): void {
  for (const o of readyRoots(m)) {
    bury(m, o);
  }
  all.delete(m);
}

/** The boxes the cables go round, of a part just built, in the space of `root`: the machine's root, or what holds the part meanwhile. */
export function solidsOf(root: Object3D, b: PartBuild): Map<Object3D, RopeSolid> {
  const out = new Map<Object3D, RopeSolid>();
  for (const ob of b.obstacles) {
    const { min, max } = ownBox(root, ob);
    if (min.x <= max.x) {
      out.set(ob, { min: [min.x, min.y, min.z], max: [max.x, max.y, max.z] });
    }
  }
  return out;
}
