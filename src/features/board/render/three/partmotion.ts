// A part's motion, played on the machine (`buildmotion.ts` says how each moment looks): the first pose, each step, the settle and the end. Build my
// PC's stage (`buildstage/motion.ts`, `tick.ts`) and the game's world (`world/partplay.ts`) both play a part with this, so a part goes in and comes
// out the same way in both.
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import { findById } from '@/core/render/three/pick';
import { fanHost, fittedRadiator } from '@/features/board/sim/board';
import type * as boardTypes from '@/features/board/sim/board';
import { isPump } from '@/features/board/sim/removal';
import { PSU_BODY, PSU_COVER } from './basement3d';
import { LEVER_OPEN } from './boardhw3d';
import { latchOpen, motionFor, motionSeconds, placed, poseAt, solidAt } from './buildmotion';
import type * as buildmotionTypes from './buildmotion';
import type { LoopHoses } from './cooler3d';
import { PartFade } from './partfade';

type Object3D = threeTypes.Object3D;
type Pose = buildmotionTypes.Pose;

/** The way a motion plays: a part coming out, or going in. */
export type Dir = 'out' | 'in';

/** What is outlined now: nothing while a part moves (its outline would trail it), in the game and on Build my PC's stage. */
export const outlinedNow = <T>(moving: boolean, ids: () => T[]): T[] => (moving ? [] : ids());

/** How long a part that went in settles for (s). */
export const SETTLE_SECONDS = 0.2;
/** How far past its seat a part that went in dips (layout units). */
const SETTLE_DEPTH = 40;

/**
 * A motion that plays: its objects (each turns about `pivot`, the middle of them all in its parent's frame), or a `drive` that reads the pose
 * itself (the hoses) and an `end` that puts them away. `fade` draws them see-through at the far end of their way (`solidAt`).
 */
export interface PartAnim {
  objs: {
    o: Object3D;
    base: [number, number, number];
    baseTurn: number;
    baseTilt: number;
    pivot: [number, number];
  }[];
  kind: string;
  dir: Dir;
  t: number;
  latches: Object3D[];
  done: () => void;
  drive?: (p: Pose, steps: number) => void;
  /** The motion lasts while this holds, not by its keyframes (the plug hand plays it: `world/partsteps.ts`). */
  held?: () => boolean;
  /** What puts a driven thing away at the end: `shown` when it ends at its seat (a way in, or a motion called off). */
  end?: (shown: boolean) => void;
  fade?: PartFade;
}

/** The rope's steps for a frame of `dt` seconds (the hoses, `LoopHoses.pose`): about 240 a second, as the cable hand's. */
const ropeSteps = (dt: number): number => Math.max(2, Math.min(24, Math.round(dt * 240)));

/** What a motion starts with: its kind (`motionFor`), the way it plays, the socket of the part (its latches swing with it) and what the player of its last step calls. */
export interface MotionStart {
  kind: string;
  dir: Dir;
  slot?: string;
  done?: () => void;
}

/**
 * The motion of a part in this slot: a fan on a case mount comes off its own wall first (the mount's id starts with its side), a heatsink's fan lifts
 * off it; a SATA drive comes out on its cage's tray (`tray`), an M.2 stick off its socket, a loop's pump head twists free (`pump`).
 */
export function motionOf(kind: string, slot: string, board?: boardTypes.Board): string {
  if (kind === 'fan' && /^(?:vrm|ram)-sink/u.test(fanHost(slot) ?? '')) {
    return 'fan-sink';
  }
  if (kind === 'fan' && (fanHost(slot) ?? '') === '') {
    return board && fittedRadiator(board)?.mounts.includes(slot) === true
      ? 'fan-rad'
      : `fan-${slot.replace(/\d+$/u, '')}`;
  }
  if (kind === 'storage' && slot.startsWith('sata')) {
    return 'tray';
  }
  if (kind === 'cooler' && board?.devices.some((d) => d.slot === slot && isPump(d)) === true) {
    return 'pump';
  }
  return kind;
}

/** The object that stands for a fitted part on the machine `root`, or null (the shroud's cover also answers to 'psu': the supply's own group holds the unit). */
export const partObject = (root: Object3D, id: string, kind: string): Object3D | null =>
  findById(root, id) ?? (kind === 'psu' ? (root.getObjectByName(PSU_BODY)?.parent ?? null) : null);

/** A power supply's shroud cover: it comes off before the supply and goes back on after it. Null for another kind of part, or a machine with no cover. */
export const coverOf = (root: Object3D, kind: string): Object3D | null =>
  kind === 'psu' ? (root.getObjectByName(PSU_COVER) ?? null) : null;

/**
 * Hold a shroud's cover off and out of sight while the supply goes in (it fades in on its own way back). Gives what puts it back at its seat, shown,
 * for its motion in.
 */
export function coverOff(cover: Object3D): () => void {
  const far = poseAt(motionFor('shroud'), 0, 'in').offset;
  cover.position.set(cover.position.x + far[0], cover.position.y + far[1], cover.position.z + far[2]);
  cover.visible = false;
  return () => {
    cover.position.set(cover.position.x - far[0], cover.position.y - far[1], cover.position.z - far[2]);
    cover.visible = true;
  };
}

/** The latches that swing with a part of this socket: a stick's two socket latches, the CPU's load lever. */
function latchesOf(root: Object3D, kind: string, slot: string): Object3D[] {
  const latches: Object3D[] = [];
  root.traverse((o) => {
    if (kind === 'ram' && o.userData['dimm'] === slot) {
      latches.push(...o.children);
    } else if (kind === 'cpu' && o.userData['leverOf'] === slot) {
      latches.push(o);
    }
  });
  return latches;
}

/** Is this latch a socket's lever (`userData.leverOf`: the slot it holds) rather than a DIMM latch? */
function isLever(tag: unknown): boolean {
  return typeof tag === 'string' && tag !== '';
}

/** Some latches (a stick's socket latches, the CPU's load lever), `open` of the way open (0 shut, 1 open). */
function turn(latches: readonly Object3D[], open: number): void {
  for (const l of latches) {
    if (isLever(l.userData['leverOf'])) {
      l.rotation.y = LEVER_OPEN * open;
    } // (the load lever lifts about its long side)
    else {
      const end: unknown = l.userData['latchEnd'];
      l.rotation.x = (typeof end === 'number' ? end : 0) * 0.5 * open;
    }
  }
}

/** The latches and the CPU's load lever of a part that moves, `open` of the way open. */
function turnLatches(a: PartAnim, open: number): void {
  turn(a.latches, open);
}

/**
 * The socket `slot` stands ready for a part that waits its turn to go in: its latches are open, as the way in starts (the machine builds them shut
 * about a fitted part, and the part is still out of sight).
 */
export function readySocket(root: Object3D, kind: string, slot: string): void {
  turn(latchesOf(root, kind, slot), latchOpen(motionFor(kind), 0, 'in'));
}

/** The objects at a pose (a card tips about y; a fan on a side mount is built with its own quarter turn about y, which the motion keeps). */
function pose(a: PartAnim, p: Pose): void {
  for (const x of a.objs) {
    x.o.position.set(...placed(x.base, x.pivot, p.turn, p.offset));
    x.o.rotation.z = x.baseTurn + p.turn;
    x.o.rotation.y = x.baseTilt + p.tilt;
  }
}

/** The objects back at their seat, as the motion found them. */
function seat(a: PartAnim): void {
  for (const x of a.objs) {
    x.o.position.set(x.base[0], x.base[1], x.base[2]);
    x.o.rotation.z = x.baseTurn;
    x.o.rotation.y = x.baseTilt;
  }
}

/**
 * Start a motion on some objects of the machine `root` together, at its first pose (none: the time still passes, so a log reads right). The parts
 * turn about their common middle: they are built at the machine's origin, so their own origin is far off; only a motion that turns needs it.
 */
export function startMotion(root: Object3D, objs: readonly Object3D[], how: MotionStart): PartAnim {
  const { kind, dir, slot = '' } = how,
    m = motionFor(kind);
  const box = new Box3();
  if (m.keys.some((x) => x.hold === true || (x.turn !== undefined && x.turn !== 0 && !Number.isNaN(x.turn)))) {
    for (const o of objs) {
      o.updateWorldMatrix(true, true);
      box.expandByObject(o);
    }
  }
  const mid = box.isEmpty() ? null : box.getCenter(new Vector3());
  const list = objs.map((o) => {
    const c = mid && o.parent ? o.parent.worldToLocal(mid.clone()) : o.position;
    return {
      o,
      base: [o.position.x, o.position.y, o.position.z] as [number, number, number],
      baseTurn: o.rotation.z,
      baseTilt: o.rotation.y,
      pivot: [c.x, c.y] as [number, number],
    };
  });
  const fade = objs.length > 0 ? new PartFade(objs) : undefined;
  fade?.set(solidAt(m, 0, dir));
  const a: PartAnim = {
    objs: list,
    kind,
    dir,
    t: 0,
    // (a stick's socket latches and the CPU's lever swing with it: the ones of its own slot)
    latches: slot === '' ? [] : latchesOf(root, kind, slot),
    done: how.done ?? ((): void => undefined),
    ...(fade ? { fade } : {}),
  };
  pose(a, poseAt(m, 0, dir));
  turnLatches(a, latchOpen(m, 0, dir));
  return a;
}

/** A part going in settles: it dips a little past its seat along the way it came, then comes back (a damped spring). */
function settle(a: PartAnim, m: buildmotionTypes.Motion): void {
  const u = (a.t - motionSeconds(m)) / SETTLE_SECONDS,
    far = must(m.keys.at(-1), 'last keyframe').at,
    reach = Math.hypot(...far) || 1;
  const k = (-SETTLE_DEPTH * Math.exp(-5 * u) * Math.sin(u * Math.PI * 3)) / reach;
  for (const x of a.objs) {
    x.o.position.set(x.base[0] + far[0] * k, x.base[1] + far[1] * k, x.base[2] + far[2] * k);
  }
}

/**
 * The end of a motion, now: a part that went in is at its seat; a part that came out is hidden where its way ended, its latches open. `back`: the
 * motion is called off and the parts stand shown at their seat, as it found them. The fade's copies go after the hide, or the part would show
 * solid for a frame.
 */
export function endMotion(a: PartAnim, back = false): void {
  const seated = a.dir === 'in' || back;
  if (seated) {
    seat(a);
  }
  for (const x of a.objs) {
    x.o.visible = seated;
  }
  turnLatches(a, a.dir === 'out' && !back ? 1 : 0);
  a.end?.(seated);
  a.fade?.end();
}

/**
 * The loop's hoses (`LoopHoses`) come off or go on: the compression rings, then the ends slide along their fittings, then the pair is carried on its
 * own weight (a live rope). They end hidden when they came off.
 */
export function startHoses(h: Pick<LoopHoses, 'root' | 'pose' | 'rest'>, dir: Dir, done?: () => void): PartAnim {
  const m = motionFor('hoses'),
    p = poseAt(m, 0, dir),
    fade = new PartFade([h.root]);
  h.root.visible = true;
  h.pose(p.slide, p.offset, 2);
  fade.set(solidAt(m, 0, dir));
  return {
    objs: [],
    kind: 'hoses',
    dir,
    t: 0,
    latches: [],
    done: done ?? ((): void => undefined),
    fade,
    drive: (q, steps) => {
      h.pose(q.slide, q.offset, steps);
    },
    end: (shown) => {
      h.rest();
      h.root.visible = shown;
    },
  };
}

/**
 * One step of a motion, `dt` seconds on: the pose, the fade, the latches, then the settle of a part that went in, then its end (`endMotion`).
 * Gives the pose (its words say what happens now) and whether the motion has ended: the caller then drops it and calls its `done`.
 */
export function stepMotion(a: PartAnim, dt: number): { pose: Pose; ended: boolean } {
  a.t += dt;
  const m = motionFor(a.kind),
    p = poseAt(m, a.t, a.dir),
    total = motionSeconds(m);
  pose(a, p);
  a.drive?.(p, ropeSteps(dt));
  a.fade?.set(solidAt(m, a.t, a.dir));
  turnLatches(a, latchOpen(m, a.t, a.dir));
  if (a.held ? a.held() : a.t < total) {
    return { pose: p, ended: false };
  }
  if (a.dir === 'in' && !a.drive && !a.held && a.t < total + SETTLE_SECONDS) {
    settle(a, m);
    return { pose: p, ended: false };
  }
  endMotion(a);
  return { pose: p, ended: true };
}
