// The stand-ins of a model made again a little at a time (partlod.ts, `PartLod.pace`): what changed since they were made, and the ones to make, a
// piece a step. Meanwhile the parts draw themselves, so the picture is the same: only the draws are more for a moment.
import type * as threeTypes from 'three';
import { must } from '../must';
import { BIG, LOD_RADII } from './lodrules';
import type * as lodTypes from './lodrules';
import { buildInto, meshesOf, setsOf, standInSteps } from './standins';
import type * as standinsTypes from './standins';

/** One stand-in as built: its mesh under its anchor, the meshes it draws for, its set's key, their class and the layers they draw on. */
export interface Built extends standinsTypes.StandIn {
  anchor: threeTypes.Object3D;
  cls: number;
  mask: number;
  held: boolean;
}

/**
 * A mesh with no other of its set in its class goes to the next greater class that has one: alone it drew as itself for good, so it costs no draw
 * near, and one less once that class is far.
 */
function carryUp(classes: lodTypes.Source[][]): void {
  // (a mesh with a list of materials is in more than one set: it stays, and counts for each)
  const counts = classes.map((own) => {
    const n = new Map<string, number>();
    for (const key of own.flatMap((s) => s.key.split(' + '))) {
      n.set(key, (n.get(key) ?? 0) + 1);
    }
    return n;
  });
  for (const [cls, own] of classes.entries()) {
    for (const s of own.filter((o) => counts[cls]?.get(o.key) === 1)) {
      const up = counts.findIndex((n, i) => i > cls && n.has(s.key));
      if (up > cls) {
        classes[up]?.push(s);
        counts[up]?.set(s.key, (counts[up].get(s.key) ?? 0) + 1);
        own.splice(own.indexOf(s), 1);
      }
    }
  }
}

/** The meshes under the anchors by size class (`lodSources`), each with others of its set where it can (`carryUp`). */
export function byAnchor(sources: readonly lodTypes.Source[]): Map<threeTypes.Object3D, threeTypes.Mesh[][]> {
  const by = new Map<threeTypes.Object3D, lodTypes.Source[][]>();
  for (const s of sources) {
    const sets = by.get(s.anchor) ?? LOD_RADII.map(() => []);
    by.set(s.anchor, sets);
    must(sets[s.cls], 'size class').push(s);
  }
  return new Map(
    [...by].map(([anchor, sets]) => {
      carryUp(sets);
      return [anchor, sets.map((own) => own.map((s) => s.mesh))];
    }),
  );
}

/** Is `o` still under `anchor`, shown with all over it? */
export function seenUnder(o: threeTypes.Object3D, anchor: threeTypes.Object3D): boolean {
  for (let p: threeTypes.Object3D | null = o; p; p = p.parent) {
    if (p === anchor) {
      return true;
    }
    if (!p.visible) {
      return false;
    }
  }
  return false;
}

/** The stand-ins `first`, and with `shared` each of `built` that shares a mesh with one of them: a mesh draws whole or not at all. */
export function withSharers(built: readonly Built[], first: readonly Built[], shared: boolean): Set<Built> {
  const out = new Set(first);
  for (let grew = shared && out.size > 0; grew;) {
    grew = false;
    const meshes = new Set([...out].flatMap((b) => b.sources));
    for (const b of built) {
      if (!out.has(b) && b.sources.some((s) => meshes.has(s))) {
        out.add(b);
        grew = true;
      }
    }
  }
  return out;
}

/** What the work asks of the model's stand-ins. */
export interface Making {
  /** An anchor's stand-ins as they stand. */
  of: (anchor: threeTypes.Object3D) => Built[];
  /** Gives what `read` gives while the parts of these stand-ins stand on their own layers. */
  bare: <T>(built: readonly Built[], read: () => T) => T;
  /** Take these of an anchor away and put those in, in one go. */
  swapIn: (anchor: threeTypes.Object3D, out: readonly Built[], made: readonly Built[]) => void;
  pals: (anchor: threeTypes.Object3D) => Map<string, threeTypes.MeshStandardMaterial>;
  /** The model's meshes, as it stands (`lodSourceSteps`). */
  sources: () => Generator<void, lodTypes.Source[]>;
  /** Does the overview's class draw as stand-ins now? If not, it is made when the overview is next reached (`owe`). */
  big: () => boolean;
  owe: () => void;
}

/** How long a model stands unchanged before its stand-ins are made again (ms). */
const SETTLE_MS = 500;

/** The anchors whose stand-ins are to be made again, and the work on them. */
export class LodWork {
  private readonly due = new Set<threeTypes.Object3D>();
  private since = 0;
  private job: Generator<void> | null = null;

  constructor(private readonly m: Making) {}

  /** These anchors are to be made again; `changed`: their model changed just now (it may change again: the work waits for it to rest). */
  add(anchors: readonly threeTypes.Object3D[], changed: boolean): void {
    this.stop();
    for (const o of anchors) {
      this.due.add(o);
    }
    if (changed) {
      this.since = performance.now();
    }
  }

  /** An anchor (all with none given) needs no more work. */
  clear(only?: threeTypes.Object3D): void {
    this.stop();
    if (only) {
      this.due.delete(only);
    } else {
      this.due.clear();
    }
  }

  /** Is nothing left to make? */
  get done(): boolean {
    return this.due.size === 0;
  }

  /** The work under way is out of date: it starts again. */
  stop(): void {
    this.job?.return(null);
    this.job = null;
  }

  /** Some of the work, for `ms`. */
  run(ms: number): void {
    const now = performance.now();
    if (this.due.size === 0 || now - this.since < SETTLE_MS) {
      return;
    }
    this.job ??= this.steps();
    while (performance.now() < now + ms) {
      if (this.job.next().done === true) {
        this.job = null;
        return;
      }
    }
  }

  private *steps(): Generator<void> {
    const by = byAnchor(yield* this.m.sources());
    for (const anchor of this.due) {
      const sets = by.get(anchor) ?? [],
        big = this.m.big();
      yield* anchorSteps(anchor, sets, { big, m: this.m });
      if (!big && (sets[BIG]?.length ?? 0) > 1) {
        this.m.owe();
      }
      this.due.delete(anchor);
      yield;
    }
  }
}

/** A set to make for a class of an anchor's meshes, the layers its meshes draw on, and its stand-in as it stands. */
interface Todo {
  set: standinsTypes.StandSet;
  cls: number;
  mask: number;
  was: Built | undefined;
}

const sameMeshes = (a: readonly threeTypes.Mesh[], b: readonly threeTypes.Mesh[]): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** The sets of an anchor's `meshes` of the class `cls`, and the stand-ins it `had` of that class. */
const todoOf = (meshes: readonly threeTypes.Mesh[], cls: number, had: readonly Built[]): Todo[] =>
  setsOf(meshes).map((set) => ({
    set,
    cls,
    mask: set.pieces[0]?.m.layers.mask ?? 1,
    was: had.find((b) => b.key === set.key),
  }));

/**
 * One anchor's stand-ins brought in line with its meshes `by` class, a `yield` after each piece: a stand-in whose set holds the same meshes stays,
 * each other one is made. They go in together at the end: the shadows' scan sees one change, and a mesh of two stand-ins draws whole.
 */
function* anchorSteps(
  anchor: threeTypes.Object3D,
  by: readonly threeTypes.Mesh[][],
  { big, m }: { big: boolean; m: Making },
): Generator<void> {
  anchor.updateWorldMatrix(true, true);
  const had = m.of(anchor),
    todo: Todo[] = [],
    into = buildInto(anchor, m.pals(anchor)),
    stay = new Set<Built>(),
    made: Built[] = [];
  for (const [cls, meshes] of by.entries()) {
    if (cls !== BIG || big) {
      const own = had.filter((b) => b.cls === cls);
      // (all of the anchor's: a mesh may come from another class's stand-in, `carryUp`)
      todo.push(...m.bare(had, () => todoOf(meshes, cls, own)));
      yield;
    }
  }
  try {
    for (const { set, cls, mask, was } of todo) {
      if (was && sameMeshes(was.sources, meshesOf(set))) {
        stay.add(was);
        continue;
      }
      const s = yield* standInSteps(set, into);
      if (s) {
        s.mesh.removeFromParent(); // (its parts draw until it is in)
        made.push({ ...s, anchor, cls, mask, held: false });
      }
      yield;
    }
    m.swapIn(
      anchor,
      had.filter((b) => !stay.has(b)),
      made.splice(0),
    );
  } finally {
    // (cut short: these were never drawn)
    for (const { mesh } of made) {
      mesh.geometry.dispose();
    }
  }
}
