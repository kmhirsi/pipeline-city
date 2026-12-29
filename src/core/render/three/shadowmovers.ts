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
export function shownIn(o: Object3D, scene: Object3D): boolean {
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
  private movedAt = 0;
  /** The always movers the last scan saw. */
  private always: readonly Object3D[] = [];
  /** The always movers any scan saw. */
  private readonly steady = new WeakSet<Object3D>();

  /** The always movers in the scene now: a new one joins at once. Returns the ones that joined. */
  keep(always: readonly Object3D[]): Object3D[] {
    this.always = [...always];
    for (const o of always) {
      this.steady.add(o);
    }
    return this.add(this.always.filter((o) => !within(o, this.set)));
  }

  /** A scan saw casters move: those that are no movers yet join. Returns them: the still pictures hold them where they stood. */
  join(fresh: readonly Object3D[], now: number): Object3D[] {
    this.movedAt = now;
    return this.add(fresh.filter((o) => !within(o, this.set)));
  }

  /**
   * Nothing has moved for a while: all but the always movers are forgotten. Returns those: no still picture holds them. An always mover that
   * is hidden (a rotor out of view) stays one while it is in the scene: no still picture held it, and none may when it shows again.
   */
  settle(now: number): Object3D[] {
    if (this.list.length === this.always.length || now - this.movedAt <= SETTLE_MS) {
      return [];
    }
    const shown = new Set(this.always),
      left = this.list.filter((o) => shown.has(o) || (this.steady.has(o) && inAScene(o))),
      forgotten = this.list.filter((o) => !this.steady.has(o));
    this.list = left;
    this.set = new Set(left);
    return forgotten;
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

  private add(joined: Object3D[]): Object3D[] {
    if (joined.length === 0) {
      return joined;
    }
    const all = new Set([...this.set, ...joined]);
    // only the topmost: a mover's subtree is kept out and drawn with it
    this.list = [...all].filter((o) => !o.parent || !within(o.parent, all));
    this.set = new Set(this.list);
    return joined;
  }
}
