// The shelf part in the player's hand, in the game (drag3d.ts) and in Build my PC (`buildstage/outline.ts`): the shop's own model of it hangs under the
// pointer, turned as it will sit, as far away as the start of its way in. Let go over a socket it stays there until its motion takes it (`join.ts`);
// let go anywhere else it shrinks away.
import { Box3, Group, Mesh, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { linked, startPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { disposeTree } from '@/core/render/three/geometry';
import { seeThrough } from '@/core/render/three/pick';
import type { Snapshot } from '@/worker/protocol';
import { getSpec, isServerPart } from '@/features/board/sim/specs';
import { buildShowcaseModel, loadServerParts } from '../showcase';
import { dropDrop, dropWaits, offerDrop } from './join';
import { CARRIED_KINDS, LEAN, seatTurn, startPoint } from './turns';
import type { Point } from './types';

/** What it draws in and reads. */
export interface CarryHost {
  scene: threeTypes.Scene;
  /** What it hangs in, the machine's place, which `camera` is seen from. */
  place: threeTypes.Object3D;
  camera: threeTypes.PerspectiveCamera;
  renderer: threeTypes.WebGLRenderer;
  snapshot: () => Snapshot | null;
  /** A machine that is no PC (a server in its rack): where the way in to this slot starts and how the shop's model is turned there, in `place`; null: a PC. */
  seat?: (item: CarryItem, slot: string) => { at: threeTypes.Vector3; turn: threeTypes.Quaternion } | null;
  /** Ask for a frame. */
  ask: () => void;
}
/** The item picked up. `slots`: the sockets that take it. */
export interface CarryItem {
  spec: string;
  kind: string;
  slots: readonly string[];
}

/** Held; let go over a socket, waiting for its motion; or going away. */
type State = 'held' | 'dropped' | 'gone';

interface Copy {
  item: CarryItem;
  /** The part's middle is `root`'s origin; `model` turns in it. */
  root: Group;
  model: Group;
  size: number;
  /** The programs it waits for before it is drawn (null: it is in the scene). */
  programs: compileTypes.Program[] | null;
  frames: ((cam: threeTypes.PerspectiveCamera, H: number) => void)[];
  state: State;
  at: Point;
  slot: string | null;
  /** The part's middle in the machine's place, and its distance ahead of the camera (null: not placed yet). */
  world: threeTypes.Vector3;
  ahead: number | null;
  /** How big it is drawn (0 to 1), and how much bigger than life far from the PC. */
  grown: number;
  bigger: number;
  /** Half its size on the screen (px). */
  half: number;
  /** Seconds since it was let go. */
  t: number;
}

/**
 * It is drawn this share of the way from the eye to its place, and as much smaller: it looks the same, and passes in front of the case and the desk
 * instead of through them.
 */
const NEARER = 0.6;
/** The least it measures on the screen (px, of its longest side) until it is over its socket: far from the PC a stick is a speck. */
const LEAST_PX = 90,
  ABOVE_MAX = 110;
/** Seconds it takes to appear or to go; the longest it waits for its motion (the parts in its way come out first: it goes before it is in their way). */
const GROW_S = 0.14,
  WAIT_S = 2.5;
/** How fast its distance, its size and its turn follow (per second). */
const FOLLOW = 14,
  MEET = 9;

const isFrame = (f: unknown): f is Copy['frames'][number] => typeof f === 'function',
  isEnd = (f: unknown): f is () => void => typeof f === 'function';

/** Its shop model, centred on the origin and out of the pointer's way; null for one that is not carried. */
function copyOf(item: CarryItem, at: Point): Copy | null {
  const shown = CARRIED_KINDS.has(item.kind) ? buildShowcaseModel(item.spec) : null;
  if (!shown) {
    // (a part of a server: its model is there for the next time)
    const spec = getSpec(item.spec);
    if (spec && isServerPart(spec)) {
      void loadServerParts();
    }
    return null;
  }
  const mid = new Box3().setFromObject(shown),
    centre = mid.getCenter(new Vector3());
  const root = new Group(),
    model = new Group(),
    frames: Copy['frames'] = [];
  shown.position.sub(centre);
  model.add(shown);
  root.add(model);
  root.traverse((o) => {
    seeThrough(o);
    if (o instanceof Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
    const frame: unknown = o.userData['frame'];
    if (isFrame(frame)) {
      frames.push(frame);
    }
  });
  const span = mid.getSize(new Vector3()),
    size = Math.max(span.x, span.y, span.z);
  const how = { programs: null, state: 'held', slot: null, world: new Vector3(), ahead: null } as const;
  return { item, root, model, size, frames, at, ...how, grown: 0, bigger: 1, half: LEAST_PX / 2, t: 0 };
}
function drop(c: Copy): void {
  c.root.removeFromParent();
  c.root.traverse((o) => {
    const end: unknown = o.userData['dispose'];
    if (isEnd(end)) {
      end();
    }
  });
  disposeTree(c.root);
}

export class Carried {
  private cur: Copy | null = null;

  constructor(private readonly host: CarryHost) {}

  /** Is there a copy to draw (held, waiting for its motion, or going away)? */
  get active(): boolean {
    return this.cur !== null;
  }

  /** How far (px) over the pointer its label stands clear of it; 0 while no copy shows (a kind with no model, programs that still link). */
  get above(): number {
    return this.cur?.programs === null ? Math.min(ABOVE_MAX, this.cur.half) : 0;
  }

  /** A shelf part is picked up at a point of the page. */
  take(item: CarryItem, at: Point): void {
    this.clear();
    const c = copyOf(item, at),
      { renderer, camera, scene, ask } = this.host;
    if (!c) {
      return;
    }
    // (its programs link while the label alone is carried: no frame waits for them)
    c.programs = startPrograms(renderer, c.root, { cam: camera, scene });
    this.cur = c;
    ask();
  }

  /** The pointer moved; `slot`: the socket under it that takes the part, or null. */
  move(at: Point, slot: string | null): void {
    if (this.cur?.state === 'held') {
      this.cur.at = at;
      this.cur.slot = slot;
      this.host.ask();
    }
  }

  /** Let go: over the socket `slot`, whose motion starts here, or nowhere (null). */
  letGo(slot: string | null): void {
    const c = this.cur;
    if (c?.state !== 'held') {
      return;
    }
    c.t = 0;
    c.state = 'gone';
    if (slot !== null) {
      c.slot = slot;
      this.place(c, 0);
      c.state = 'dropped';
      offerDrop(slot, this.host.place.localToWorld(c.world.clone()));
    }
    this.host.ask();
  }

  /** No motion comes for the part let go: it goes away. */
  giveUp(): void {
    if (this.cur?.state === 'dropped') {
      dropDrop();
      this.cur.state = 'gone';
    }
  }

  /** A frame, after the parts' motions took their step. */
  frame(dt: number): void {
    const c = this.cur;
    if (!c) {
      return;
    }
    this.host.ask();
    c.t += dt;
    if (c.state === 'dropped' && !dropWaits()) {
      // (the part itself stands here now)
      this.clear();
      return;
    }
    if (c.t > WAIT_S) {
      this.giveUp();
    }
    const step = dt / GROW_S;
    c.grown = c.state === 'gone' ? c.grown - step : Math.min(1, c.grown + step);
    if (c.grown <= 0) {
      this.clear();
      return;
    }
    this.draw(c, dt);
  }

  /** Away at once. */
  clear(): void {
    if (this.cur) {
      dropDrop();
      drop(this.cur);
      this.cur = null;
    }
  }

  private draw(c: Copy, dt: number): void {
    const { place, camera, renderer } = this.host;
    if (c.programs) {
      if (!linked(c.programs)) {
        c.grown = 0.01;
        return;
      }
      c.programs = null;
      place.add(c.root);
    }
    const seat = c.state === 'dropped' ? this.host.seat?.(c.item, c.slot ?? '') : null;
    if (c.state === 'held') {
      this.place(c, dt);
    } else if (seat) {
      // (a server's part starts its own way at its far end: the copy goes to meet it)
      c.world.lerp(seat.at, 1 - Math.exp(-MEET * dt));
    }
    const g = c.grown * (2 - c.grown);
    c.root.position.copy(camera.position).lerp(c.world, NEARER);
    c.root.scale.setScalar(NEARER * c.bigger * (0.6 + 0.4 * g));
    c.root.visible = c.state !== 'gone' || g > 0.05;
    for (const f of c.frames) {
      f(camera, renderer.domElement.height * NEARER);
    }
  }

  /** Under the pointer, as far ahead as its way in starts, turned for its socket. `dt` 0: at once. */
  private place(c: Copy, dt: number): void {
    const { camera, renderer, snapshot } = this.host,
      s = snapshot(),
      slot = c.slot ?? c.item.slots[0] ?? '',
      k = dt > 0 ? 1 - Math.exp(-FOLLOW * dt) : 1;
    const box = renderer.domElement.getBoundingClientRect(),
      forward = camera.getWorldDirection(new Vector3());
    const { at, turn } = this.host.seat?.(c.item, slot) ?? {
        at: startPoint(c.item.kind, slot, s),
        turn: seatTurn(c.item.kind, slot, s),
      },
      goal = Math.max(at.sub(camera.position).dot(forward), c.size * 1.5);
    c.ahead = c.ahead === null ? goal : c.ahead + (goal - c.ahead) * k;
    const x = ((c.at.cx - box.left) / box.width) * 2 - 1,
      y = 1 - ((c.at.cy - box.top) / box.height) * 2,
      ray = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position);
    c.world.copy(camera.position).addScaledVector(ray, c.ahead / ray.dot(forward));
    const px = (c.size * box.height) / (2 * c.ahead * Math.tan((camera.fov * Math.PI) / 360)),
      bigger = c.slot === null ? Math.max(1, LEAST_PX / px) : 1;
    c.half = (px * bigger) / 2;
    c.bigger = c.grown < 0.02 ? bigger : c.bigger + (bigger - c.bigger) * k;
    c.model.quaternion.slerp(c.slot === null ? turn.premultiply(LEAN) : turn, c.grown < 0.02 ? 1 : k);
  }
}
