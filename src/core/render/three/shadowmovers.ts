// The movers of the shadow cache (shadows.ts): the casters kept out of the still pictures and drawn over them. A caster that moves joins them;
// when nothing has moved for a while they are forgotten. An object that swings again and again (`userData.mover`, the case's side panel) and a
// fan's rotor (`userData.spin`) are always one, so a step of theirs needs no whole-scene draw: every light's still picture is without them already.
import type * as threeTypes from 'three';
import { inAScene } from './shadowbounds';
import { within } from './shadowcasters';

type Object3D = threeTypes.Object3D;

/** Nothing moved for this long (ms): the movers join the still casters again. */
const SETTLE_MS = 1000;

/** Is `o` shown in `scene`: it and every parent up to the scene visible, and the scene reached? */
function shownIn(o: Object3D, scene: Object3D): boolean {
  let p: Object3D | null = o;
  for (; p && p !== scene; p = p.parent) {
    if (!p.visible) {
      return false;
    }
  }
  return p === scene;
}

export class Movers {
  /** The topmost of what moves, and the same as a set. */
  list: Object3D[] = [];
  set: ReadonlySet<Object3D> = new Set();
  /** Bumped when the still casters change: a light's still picture of an older one is drawn again. */
  epoch = 0;
  private movedAt = 0;
  /** The always movers the last scan saw. */
  private always: readonly Object3D[] = [];
  /** The always movers any scan saw. */
  private readonly steady = new WeakSet<Object3D>();

  /** The always movers in the scene now: a new one joins at once. */
  keep(always: readonly Object3D[]): void {
    this.always = [...always];
    for (const o of always) {
      this.steady.add(o);
    }
    this.add(this.always.filter((o) => !within(o, this.set)));
  }

  /** A scan saw casters change: those that are no movers yet join. The still pictures are then out of date, as when a still caster is gone (`stale`). */
  join(fresh: readonly Object3D[], stale: boolean, now: number): void {
    this.movedAt = now;
    const joined = fresh.filter((o) => !within(o, this.set));
    this.add(joined);
    if (joined.length === 0 && stale) {
      this.epoch++;
    }
  }

  /**
   * Nothing has moved for a while: all but the always movers are forgotten. True when some were: no still picture holds them. An always mover that
   * is hidden (a rotor out of view) stays one while it is in the scene: no still picture held it, and none may when it shows again.
   */
  settle(now: number): boolean {
    if (this.list.length === this.always.length || now - this.movedAt <= SETTLE_MS) {
      return false;
    }
    const shown = new Set(this.always),
      left = this.list.filter((o) => shown.has(o) || (this.steady.has(o) && inAScene(o))),
      forgotten = this.list.some((o) => !this.steady.has(o));
    this.list = left;
    this.set = new Set(left);
    if (forgotten) {
      this.epoch++;
    }
    return forgotten;
  }

  /** Is there an always mover: is a still picture worth a draw before the next move? */
  get kept(): boolean {
    return this.list.length > 0;
  }

  /** The movers shown in `scene`. */
  shown(scene: Object3D): Object3D[] {
    return this.list.filter((o) => shownIn(o, scene));
  }

  /** Runs `draw` with the movers hidden. */
  without(draw: () => void): void {
    const was = this.list.map((o) => ({ o, visible: o.visible }));
    for (const o of this.list) {
      o.visible = false;
    }
    try {
      draw();
    } finally {
      for (const { o, visible } of was) {
        o.visible = visible;
      }
    }
  }

  private add(joined: readonly Object3D[]): void {
    if (joined.length === 0) {
      return;
    }
    const all = new Set([...this.set, ...joined]);
    // only the topmost: a mover's subtree is kept out and drawn with it
    this.list = [...all].filter((o) => !o.parent || !within(o.parent, all));
    this.set = new Set(this.list);
    this.epoch++;
  }
}
