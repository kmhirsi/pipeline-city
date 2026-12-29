// The scan of the casters, for the shadow cache (shadows.ts): which of them moved, showed or hid since the last scan. Each change makes the
// lights it reaches dirty (shadowreach.ts).
import { Sphere } from 'three';
import type * as threeTypes from 'three';
import { boundsOf, boundsUnder, casterPrint, isMesh, layersUnder, printOf } from './shadowbounds';
import type * as reachTypes from './shadowreach';
import { placedAt } from './stillworld';

/** `userData` key of an object that is always a mover. */
const MOVER = 'mover';

/** `o` moves often: the shadow cache always keeps it, and what is under it, out of the still pictures (`Movers`). */
export function alwaysMoves(o: threeTypes.Object3D): void {
  o.userData[MOVER] = true;
}

/** Is `o`, or an ancestor of it, in `set`? */
export function within(o: threeTypes.Object3D, set: ReadonlySet<threeTypes.Object3D>): boolean {
  for (let p: threeTypes.Object3D | null = o; p; p = p.parent) {
    if (set.has(p)) {
      return true;
    }
  }
  return false;
}

/** What a scan found: the casters that moved, the still ones that came into view, and the ones that are gone from it. */
export interface Changes {
  fresh: threeTypes.Object3D[];
  came: threeTypes.Mesh[];
  lost: threeTypes.Object3D[];
}

/** A caster at a scan: its fingerprint, and what that was taken from. */
interface Seen {
  print: number;
  placed: number | undefined;
  geometry: threeTypes.BufferGeometry;
  /** The number of the last scan that saw it. */
  scan: number;
}

/** `m` was not placed again since (`stillworld.ts`) and has the same geometry: its fingerprint is the same one. (Copies may move alone.) */
const stands = (m: threeTypes.Mesh, { placed, geometry }: Seen): boolean =>
  placed !== undefined && placed === placedAt(m) && geometry === m.geometry && !('isInstancedMesh' in m);

const _bounds = new Sphere();

export class CasterScan {
  /** Each caster shown at the last scan. */
  private readonly seen = new Map<threeTypes.Mesh, Seen>();
  /** Each spinning part's fingerprint at the last scan. */
  private spins = new Map<threeTypes.Object3D, number>();
  private nextSpins = new Map<threeTypes.Object3D, number>();
  /** Each spinning part's seat at the last scan: its parent's fingerprint. */
  private seats = new Map<threeTypes.Object3D, number>();
  private nextSeats = new Map<threeTypes.Object3D, number>();
  /** This scan's changed casters, its number, and how many casters it saw. */
  private fresh: threeTypes.Object3D[] = [];
  /** The casters that came into view in this scan, and the movers the scan was asked with. */
  private came: threeTypes.Mesh[] = [];
  private movers: ReadonlySet<threeTypes.Object3D> = new Set();
  private scans = 0;
  private shown = 0;
  /** The objects shown now that are always movers (`alwaysMoves`, and the spinning parts). */
  always: threeTypes.Object3D[] = [];

  constructor(private readonly reach: reachTypes.LightReach) {}

  /**
   * Walks `root` (every world matrix set), or takes what a walk has written down (`listed`, `flatdraw.ts`). A spinning part (`userData.spin`, a fan's rotor) always is a mover, so no still picture holds it. Its turn
   * is no move (it would be one on every frame): it only makes the lights dirty, so a catch-up redraws. A move of what carries it is one (`carried`). A mesh whose vertices move under a still matrix (`userData.live`, a held cable) changes on
   * every scan. A caster in `movers` (or under one) may go from view: no still picture holds it.
   *
   * A caster that comes into view is a still one until it moves: a PC that gets its machine back shows some 200 parts at once, and as movers they
   * were drawn into every map on every frame until they settled.
   */
  changes(
    root: threeTypes.Object3D,
    movers: ReadonlySet<threeTypes.Object3D>,
    listed?: readonly threeTypes.Object3D[],
  ): Changes {
    this.nextSpins.clear();
    this.nextSeats.clear();
    this.fresh = [];
    this.came = [];
    this.movers = movers;
    this.scans++;
    this.shown = 0;
    this.always = [];
    this.reach.newScan();
    if (listed) {
      for (const o of listed) {
        this.look(o);
      }
    } else {
      this.walk(root);
    }
    const lost = this.lost(movers),
      { spins, seats, fresh, came } = this;
    this.seats = this.nextSeats;
    this.nextSeats = seats;
    this.spins = this.nextSpins;
    this.nextSpins = spins;
    return { fresh, came, lost };
  }

  /** Was `m` shown at the last scan? */
  sees(m: threeTypes.Mesh): boolean {
    return this.seen.has(m);
  }

  /** The casters shown at the last scan. */
  get all(): Iterable<threeTypes.Mesh> {
    return this.seen.keys();
  }

  private walk(o: threeTypes.Object3D): void {
    if (o.visible && !this.look(o)) {
      for (const c of o.children) {
        this.walk(c);
      }
    }
  }

  /** Looks at `o`, which shows. Returns whether that does for all that is under it. */
  private look(o: threeTypes.Object3D): boolean {
    if (o.userData['spin'] === true) {
      this.spin(o);
      return true;
    }
    if (o.userData[MOVER] === true) {
      this.always.push(o);
    }
    if (isMesh(o) && o.castShadow) {
      this.caster(o);
    }
    return false;
  }

  private spin(o: threeTypes.Object3D): void {
    const h = printOf(o);
    if (this.spins.get(o) !== h) {
      _bounds.makeEmpty();
      this.reach.touch(o, boundsUnder(o, _bounds), layersUnder(o));
    }
    this.nextSpins.set(o, h);
    this.always.push(o);
    this.carried(o);
  }

  /** A rotor carried by a part that moves, or new in view, is a change that every light catches up with at once. */
  private carried(o: threeTypes.Object3D): void {
    const at = o.parent ? printOf(o.parent) : 0;
    if (this.seats.get(o) !== at) {
      this.fresh.push(o);
    }
    this.nextSeats.set(o, at);
  }

  /** `o` moved, or it came into view (`isNew`): that is a still caster's, but not under a mover (the still pictures are without it). */
  private changed(o: threeTypes.Mesh, isNew: boolean): void {
    if (isNew && !within(o, this.movers)) {
      this.came.push(o);
    } else {
      this.fresh.push(o);
    }
  }

  private caster(m: threeTypes.Mesh): void {
    this.shown++;
    let was = this.seen.get(m);
    const isNew = !was;
    if (!was) {
      this.seen.set(m, (was = { print: Number.NaN, placed: undefined, geometry: m.geometry, scan: this.scans }));
    }
    was.scan = this.scans;
    if (stands(m, was) && m.userData['live'] !== true) {
      return;
    }
    const print = casterPrint(m),
      same = was.print === print;
    was.print = print;
    was.placed = placedAt(m);
    was.geometry = m.geometry;
    if (!same || m.userData['live'] === true) {
      this.changed(m, isNew && m.userData['live'] !== true);
      this.reach.touch(m, boundsOf(m, _bounds), m.layers.mask);
    }
  }

  /** The still casters gone from view (hidden or removed). They are still in the still pictures. */
  private lost(movers: ReadonlySet<threeTypes.Object3D>): threeTypes.Object3D[] {
    const lost: threeTypes.Object3D[] = [];
    if (this.shown === this.seen.size) {
      return lost;
    }
    for (const [o, { scan }] of this.seen) {
      if (scan === this.scans) {
        continue;
      }
      this.seen.delete(o);
      if (!within(o, movers)) {
        lost.push(o);
        this.reach.gone(o);
      }
    }
    return lost;
  }
}
