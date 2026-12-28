// The distance LOD of a built model (the machine, PERF6): far away its small parts draw as a few merged stand-ins (`standIns`, standins.ts)
// in place of hundreds of meshes. A stand-in holds the same triangles with the same materials, so the picture, the shadows and the state
// looks stay as they are: only the draw count falls. The parts stay in the tree on a layer no camera draws (`UNDRAWN`), so a ray, `findById`
// and the outline find them as before. No WebGL here: the rule (which meshes, the size classes, the switch) is tested without a renderer.
// The size classes and the hold rule: lodrules.ts. docs/render/lod.md "The machine's stand-ins".
import type * as threeTypes from 'three';
import { BIG, LOD_RADII, farClasses, standInDraws } from './lodrules';
import type * as lodTypes from './lodrules';
import { addGuards, lodSourceSteps, lodSources } from './lodsources';
import { standIns } from './merge';
import { LodWork, byAnchor, seenUnder, withSharers } from './partlodsteps';
import type * as stepTypes from './partlodsteps';
import { UNDRAWN } from './pick';

export { drawnMeshes, lodSources } from './lodsources';
export { LOD_BAND, LOD_OVERVIEW, LOD_PX, LOD_RADII, farClasses, heldBy, sizeClass, standInDraws } from './lodrules';
export type { LodScope } from './lodrules';

type Built = stepTypes.Built;

/** The `pace` of a machine on screen (ms a frame). */
export const LOD_PACE = 2.5;

/**
 * The stand-ins of one model and their switch. `build` makes them (all, or one anchor's again), `renew` only what changed under an anchor, a
 * little a frame when it has a `pace`; `update` takes the zoom and swaps each class between its parts and its stand-ins. A swap changes only
 * layers: a part goes to `UNDRAWN` and its stand-in to the part's layers, or back. Both stay `visible`, so the shadow scan (`ShadowCache`) sees no change, and the maps hold (the depth is the same).
 */
export class PartLod {
  private built: Built[] = [];
  /** By anchor: what was shown over each source when its stand-in was made. One of them hidden since: the anchor is built again. */
  private readonly guards = new Map<threeTypes.Object3D, threeTypes.Object3D[]>();
  /** By anchor: the palette materials made for its stand-ins, kept over a rebuild (their programs stay linked). */
  private readonly pals = new Map<threeTypes.Object3D, Map<string, threeTypes.MeshStandardMaterial>>();
  private far: boolean[] = LOD_RADII.map(() => false);
  /** What stays in full detail (`hold`), and the zoom from which all does. */
  private holds: ReadonlySet<threeTypes.Object3D> = new Set();
  private ceil = Infinity;
  /** The overview's stand-ins are not made yet (or not for each anchor): the next `update` at the overview makes them. */
  private owed = false;
  /** Some mesh is a source of more than one stand-in (`settle` holds them together). */
  private shared = false;
  /**
   * How long an `update` may spend on stand-ins to make again (ms), or null: all at once, where the change is. At a pace the parts draw themselves
   * meanwhile. It waits until the model has rested a while (`LodWork`) and nothing is held (a part that moves).
   */
  pace: number | null = null;
  private readonly work = new LodWork({
    sources: () => lodSourceSteps(this.root, this.scope()),
    of: (anchor) => this.built.filter((b) => b.anchor === anchor),
    bare: (built, read) => this.bare(built, read),
    swapIn: (anchor, out, made) => {
      this.swapIn(anchor, new Set(out), made);
    },
    pals: (anchor) => this.palsOf(anchor),
    big: () => this.far[BIG] === true,
    owe: () => {
      this.owed = true;
    },
  });

  /** `scope`: the anchors and the left-out subtrees as they are now (asked on each build). */
  constructor(
    private readonly root: threeTypes.Object3D,
    private readonly scope: () => lodTypes.LodScope = () => ({}),
  ) {
    this.build();
  }

  /** The stand-in meshes (of all the classes; `far` says which draw). */
  get standIns(): readonly threeTypes.Mesh[] {
    return this.built.map((b) => b.mesh);
  }
  /** Which classes draw as stand-ins now. */
  get farNow(): readonly boolean[] {
    return this.far;
  }
  /** Are the stand-ins of the classes that are far all made? */
  get settled(): boolean {
    return this.work.done && !(this.owed && this.far[BIG] === true);
  }
  /** The meshes a stand-in draws for, or none. */
  sourcesOf(standIn: threeTypes.Object3D): readonly threeTypes.Mesh[] {
    return this.built.find((b) => b.mesh === standIn)?.sources ?? [];
  }
  /** Does this stand-in draw now (its parts do not)? */
  draws(standIn: threeTypes.Object3D): boolean {
    const b = this.built.find((x) => x.mesh === standIn);
    return b !== undefined && this.far[b.cls] === true && !b.held;
  }
  /** Is this stand-in held in full detail now (a mesh it draws for is held, or shares a stand-in with one)? */
  held(standIn: threeTypes.Object3D): boolean {
    return Boolean(this.built.find((x) => x.mesh === standIn)?.held);
  }

  /**
   * Hold these objects in full detail, each with all under it (`standInDraws`), and all of the model from the zoom `ceil` in (`farClasses`).
   * The same holds as before: no work. The ceiling takes effect at the next `update`.
   */
  hold(objects: readonly threeTypes.Object3D[], ceil = Infinity): void {
    this.ceil = ceil;
    if (objects.length === this.holds.size && objects.every((o) => this.holds.has(o))) {
      return;
    }
    this.holds = new Set(objects);
    if (this.holds.size > 0) {
      this.work.stop();
    }
    this.settle();
  }

  /**
   * Sets each stand-in's hold and swaps those that changed (and the `fresh` ones). Stand-ins that share a mesh (the materials of one mesh
   * with a list of them, `standIns`) are held together, so a mesh draws whole or not at all.
   */
  private settle(fresh?: ReadonlySet<Built>): void {
    const own = this.built.filter((b) => !standInDraws(true, b.sources, this.holds)),
      held = withSharers(this.built, own, this.shared);
    for (const b of this.built) {
      const h = held.has(b);
      if (h !== b.held || fresh?.has(b) === true) {
        b.held = h;
        this.swap(b);
      }
    }
  }

  /** Make the stand-ins again as the model stands: all, or those of one anchor (`only`: its content changed). The old ones are freed. */
  build(only?: threeTypes.Object3D): void {
    this.drop(only);
    const fresh = new Set<Built>();
    for (const [anchor, sets] of byAnchor(lodSources(this.root, this.scope()))) {
      if (only && anchor !== only) {
        continue;
      }
      const pals = this.palsOf(anchor);
      for (const [cls, meshes] of sets.entries()) {
        // the overview's class holds most of the model's triangles: it is made when the overview is first reached, not at each build
        if (cls === BIG && this.far[BIG] !== true) {
          this.owed ||= meshes.length > 1;
          continue;
        }
        for (const s of standIns(anchor, meshes, pals)) {
          const b: Built = { ...s, anchor, cls, mask: s.mesh.layers.mask, held: false };
          this.built.push(b);
          fresh.add(b);
        }
      }
      this.guard(anchor);
    }
    this.settle(fresh);
  }

  /** The palette materials of an anchor's stand-ins. */
  private palsOf(anchor: threeTypes.Object3D): Map<string, threeTypes.MeshStandardMaterial> {
    const pals = this.pals.get(anchor) ?? new Map<string, threeTypes.MeshStandardMaterial>();
    this.pals.set(anchor, pals);
    return pals;
  }

  /** Read anew what an anchor's stand-ins hang on, and whether any two share a mesh. */
  private guard(anchor: threeTypes.Object3D): void {
    const guards = new Set<threeTypes.Object3D>();
    for (const b of this.built) {
      if (b.anchor === anchor) {
        addGuards(guards, b.sources, anchor);
      }
    }
    if (guards.size > 0) {
      this.guards.set(anchor, [...guards]);
    } else {
      this.guards.delete(anchor);
    }
    // (a stand-in names each of its sources once)
    const all = this.built.flatMap((b) => b.sources);
    this.shared = new Set(all).size < all.length;
  }

  /** Take these stand-ins away and free their geometry: their parts draw again. */
  private free(gone: ReadonlySet<Built>): void {
    for (const b of gone) {
      this.swap(b, false);
      b.mesh.removeFromParent();
      b.mesh.userData['standIn'] = false;
      b.mesh.geometry.dispose();
    }
    this.built = this.built.filter((b) => !gone.has(b));
  }

  /** Take the stand-ins away (all, or one anchor's) and free their geometry: the parts draw again. Call it before an anchor's content is disposed. */
  drop(only?: threeTypes.Object3D): void {
    this.work.clear(only);
    this.free(new Set(only ? this.built.filter((b) => b.anchor === only) : this.built));
    if (only) {
      this.guards.delete(only);
    } else {
      this.guards.clear();
    }
  }

  /**
   * What is under `anchor` changed (some of it hidden, taken away, or new): its stand-ins are made again. At a `pace` only the ones that a gone mesh
   * was in go now, and the ones that change are made once the model rests.
   */
  renew(anchor: threeTypes.Object3D): void {
    if (this.pace === null) {
      this.build(anchor);
      return;
    }
    const lost = this.built.filter((b) => b.anchor === anchor && !b.sources.every((s) => seenUnder(s, anchor)));
    this.work.add([anchor], true);
    if (lost.length > 0) {
      this.free(withSharers(this.built, lost, this.shared));
      this.guard(anchor);
    }
  }

  /** What `read` gives while the parts of these stand-ins stand on their own layers (`Making`). */
  private bare<T>(built: readonly Built[], read: () => T): T {
    for (const b of built) {
      this.swap(b, false);
    }
    const out = read();
    for (const b of built) {
      this.swap(b);
    }
    return out;
  }

  /** The stand-ins `out` of an anchor go and `made` come in their place, in one go (`Making`). */
  private swapIn(anchor: threeTypes.Object3D, out: ReadonlySet<Built>, made: readonly Built[]): void {
    this.free(out);
    for (const b of made) {
      anchor.add(b.mesh);
      b.mesh.updateMatrixWorld();
    }
    this.built.push(...made);
    this.guard(anchor);
    this.settle(new Set(made));
  }

  /**
   * The switch, after the camera moved: `zoom` is the screen pixels per world unit at the model. A class that crossed its limit swaps (with
   * the dead band, `farClasses`). While any class is far, an anchor with a part hidden since its build is built again without it (the part
   * draws itself when it shows again). No class crossed and nothing hidden: a few compares and one read per guard, no other work.
   */
  update(zoom: number): void {
    const far = farClasses(zoom, this.far, this.ceil),
      was = this.far;
    this.far = far;
    if (far[BIG] === true && this.owed) {
      this.owed = false;
      this.all();
    }
    if (far.some(Boolean)) {
      const stale = [...this.guards].filter(([, nodes]) => nodes.some((o) => !o.visible)).map(([anchor]) => anchor);
      for (const anchor of stale) {
        this.renew(anchor);
      }
    }
    for (const b of this.built) {
      if (far[b.cls] !== was[b.cls]) {
        this.swap(b);
      }
    }
    if (this.pace !== null && this.holds.size === 0 && far.some(Boolean)) {
      this.work.run(this.pace);
    }
  }

  /** The stand-ins of every anchor are to be made: at once, or at the `pace`. */
  private all(): void {
    if (this.pace === null) {
      this.build();
    } else {
      this.work.add([this.root, ...(this.scope().anchors ?? [])], false);
    }
  }

  /** Put a stand-in and its parts on the layers of the side that draws (`far`: default as the class and the holds say). */
  private swap(b: Built, far = this.far[b.cls] === true && !b.held): void {
    b.mesh.layers.mask = far ? b.mask : 1 << UNDRAWN;
    for (const s of b.sources) {
      s.layers.mask = far ? 1 << UNDRAWN : b.mask;
    }
  }

  /** Free the stand-ins and the palette materials made for them. */
  dispose(): void {
    this.drop();
    for (const pals of this.pals.values()) {
      for (const m of pals.values()) {
        m.dispose();
      }
    }
    this.pals.clear();
  }
}
