// The scan of the casters, for the shadow cache (shadows.ts): which of them moved, showed or hid since the last scan. Each change makes the
// lights it reaches dirty (shadowreach.ts).
import { Sphere } from 'three';
import type * as threeTypes from 'three';
import { boundsOf, boundsUnder, casterPrint, isMesh, layersUnder, printOf } from './shadowbounds';
import type * as reachTypes from './shadowreach';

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

/** What a scan found: the casters that changed, and whether a still one is gone from view. */
export interface Changes {
  fresh: threeTypes.Object3D[];
  stale: boolean;
}

const _bounds = new Sphere();

export class CasterScan {
  /** Each shown caster's fingerprint at the last scan. */
  private seen = new Map<threeTypes.Object3D, number>();
  private next = new Map<threeTypes.Object3D, number>();
  /** Each spinning part's fingerprint at the last scan: it does not make a mover, only a change. */
  private spins = new Map<threeTypes.Object3D, number>();
  private nextSpins = new Map<threeTypes.Object3D, number>();
  /** Each spinning part's seat at the last scan: its parent's fingerprint. */
  private seats = new Map<threeTypes.Object3D, number>();
  private nextSeats = new Map<threeTypes.Object3D, number>();
  /** This scan's changed casters, and how many of its casters the last scan did not see. */
  private fresh: threeTypes.Object3D[] = [];
  private added = 0;
  /** The objects shown now that are always movers (`alwaysMoves`). */
  always: threeTypes.Object3D[] = [];

  constructor(private readonly reach: reachTypes.LightReach) {}

  /**
   * Walks `root` (every world matrix set). A spinning part (`userData.spin`, a fan's rotor) is no mover for its turn: it would move every frame. Its
   * turn counts as a change, so a catch-up redraws. It is one when what carries it moves (`carried`). A mesh whose vertices move under a still matrix (`userData.live`, a held cable) changes on
   * every scan. A caster in `movers` (or under one) may go from view: no still picture holds it.
   */
  changes(root: threeTypes.Object3D, movers: ReadonlySet<threeTypes.Object3D>): Changes {
    this.next.clear();
    this.nextSpins.clear();
    this.nextSeats.clear();
    this.fresh = [];
    this.added = 0;
    this.always = [];
    this.reach.newScan();
    this.walk(root);
    const stale = this.lost(movers),
      { seen, spins, seats } = this;
    this.seats = this.nextSeats;
    this.nextSeats = seats;
    this.seen = this.next;
    this.next = seen;
    this.spins = this.nextSpins;
    this.nextSpins = spins;
    return { fresh: this.fresh, stale };
  }

  private walk(o: threeTypes.Object3D): void {
    if (!o.visible) {
      return;
    }
    if (o.userData['spin'] === true) {
      this.spin(o);
      return;
    }
    if (o.userData[MOVER] === true) {
      this.always.push(o);
    }
    if (isMesh(o) && o.castShadow) {
      this.caster(o);
    }
    for (const c of o.children) {
      this.walk(c);
    }
  }

  private spin(o: threeTypes.Object3D): void {
    const h = printOf(o);
    if (this.spins.get(o) !== h) {
      _bounds.makeEmpty();
      this.reach.touch(o, boundsUnder(o, _bounds), layersUnder(o));
    }
    this.nextSpins.set(o, h);
    this.carried(o);
  }

  /** A rotor carried by a part that moves is a mover as the part is: the still pictures kept its shadow where the part had come from. */
  private carried(o: threeTypes.Object3D): void {
    const at = o.parent ? printOf(o.parent) : 0;
    if (this.seats.get(o) !== at) {
      this.fresh.push(o);
    }
    this.nextSeats.set(o, at);
  }

  private caster(m: threeTypes.Mesh): void {
    const h = casterPrint(m),
      was = this.seen.get(m);
    this.next.set(m, h);
    if (was === undefined) {
      this.added++;
    }
    if (was !== h || m.userData['live'] === true) {
      this.fresh.push(m);
      this.reach.touch(m, boundsOf(m, _bounds), m.layers.mask);
    }
  }

  /** Is a still caster gone from view (hidden or removed)? It is still in the still pictures. */
  private lost(movers: ReadonlySet<threeTypes.Object3D>): boolean {
    if (this.next.size - this.added >= this.seen.size) {
      return false;
    }
    let stale = false;
    for (const o of this.seen.keys()) {
      if (!this.next.has(o) && !within(o, movers)) {
        stale = true;
        this.reach.gone(o);
      }
    }
    return stale;
  }
}
