// Where an id was found (`findById`). The cards, the guide's mark and the labels ask for the same few things at each move of the camera, and one
// search walks thousands of objects: the room's whole tree first, for a thing of the machine.
import type { Object3D } from 'three';
import { findById } from './pick';

/** How long a find counts (ms): a thing that comes to stand before it in the tree under the same id is found by then. */
const KEEP_MS = 250;
/** The ids kept: past so many, those too old go. */
const MANY = 200;

interface Find {
  o: Object3D;
  root: Object3D;
  at: number;
}

/** Does `o` still stand under `root`? */
const under = (o: Object3D, root: Object3D): boolean => {
  let p: Object3D | null = o;
  while (p && p !== root) {
    p = p.parent;
  }
  return p === root;
};

/** The finds of late. One counts while it is fresh and its object still stands under its root with the id; what was not found is looked for each time. */
export class Finds {
  private readonly kept = new Map<string, Find>();

  /** The first object with this id under `roots`, in their order. */
  find(roots: readonly Object3D[], id: string, now: number): Object3D | null {
    const f = this.kept.get(id);
    if (f && now - f.at < KEEP_MS && f.o.userData['id'] === id && roots.includes(f.root) && under(f.o, f.root)) {
      return f.o;
    }
    for (const root of roots) {
      const o = findById(root, id);
      if (o) {
        this.keep(id, { o, root, at: now });
        return o;
      }
    }
    this.kept.delete(id);
    return null;
  }

  private keep(id: string, f: Find): void {
    this.kept.set(id, f);
    if (this.kept.size > MANY) {
      for (const [k, { at }] of this.kept) {
        if (f.at - at >= KEEP_MS) {
          this.kept.delete(k);
        }
      }
    }
  }
}
