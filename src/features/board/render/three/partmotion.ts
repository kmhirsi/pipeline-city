// A part's motion, played on the machine (`buildmotion.ts` says how each moment looks): the first pose, each step, the settle and the end. Build my
// PC's stage (`buildstage/motion.ts`, `tick.ts`) and the game's world (`world/partplay.ts`) both play a part with this, so a part goes in and comes
// out the same way in both.
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { contact } from '@/app/audio/contacts';
import { findById } from '@/core/render/three/pick';
import { PSU_BODY, PSU_COVER } from './basement3d';
import * as motions from './buildmotion';
import type { LoopHoses } from './cooler3d';
import * as joins from './drag/join';
import { PartFade } from './partfade';
import * as latch from './partlatch';

export { readySocket } from './partlatch';
export { SETTLE_SECONDS } from './buildmotion';
export { assemblyOf, motionOf } from './motion/kindof';

type Object3D = threeTypes.Object3D;
type Pose = motions.Pose;

/** The way a motion plays: a part coming out, or going in. */
export type Dir = 'out' | 'in';

/** What is outlined now: nothing while a part moves (its outline would trail it), in the game and on Build my PC's stage. */
export const outlinedNow = <T>(moving: boolean, ids: () => T[]): T[] => (moving ? [] : ids());

/**
 * A motion that plays: its objects (each turns about `pivot`, the middle of them all in its parent's frame, and tips about `foot`, their west end's x
 * and z), or a `drive` that reads the pose itself (the hoses) and an `end` that puts them away. `fade` draws them see-through at the far end of
 * their way (`solidAt`).
 */
export interface PartAnim {
  objs: {
    o: Object3D;
    base: [number, number, number];
    baseTurn: number;
    baseTilt: number;
    pivot: [number, number];
    foot: [number, number];
  }[];
  kind: string;
  dir: Dir;
  t: number;
  latches: Object3D[];
  /** The screws, latches and plugs that the motion works while the part holds still (`motion/fixings.ts`). */
  fixings?: Object3D[];
  /** What goes and comes with the part at its own place: a drive's cables. */
  along?: Object3D[];
  /** What the part hides in its socket (`underOf`): it shows while the part is on its way. */
  under?: Object3D[];
  done: () => void;
  drive?: (p: Pose, steps: number) => void;
  /** The motion lasts while this holds, not by its keyframes (the plug hand plays it: `world/partsteps.ts`). */
  held?: () => boolean;
  /** What puts a driven thing away at the end: `shown` when it ends at its seat (a way in, or a motion called off). */
  end?: (shown: boolean) => void;
  fade?: PartFade;
  /** The way from where the player let go of the part. */
  join?: joins.Join | undefined;
  /** The same parts start the other way, from their seat or to it (a change undone). */
  again?: (dir: Dir) => PartAnim;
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
  const far = motions.poseAt(motions.motionFor('shroud'), 0, 'in').offset;
  cover.position.set(cover.position.x + far[0], cover.position.y + far[1], cover.position.z + far[2]);
  cover.visible = false;
  return () => {
    cover.position.set(cover.position.x - far[0], cover.position.y - far[1], cover.position.z - far[2]);
    cover.visible = true;
  };
}

/** The objects at a pose (a part tips about y, its foot; a fan on a side mount is built with its own quarter turn about y, which the motion keeps). */
function pose(a: PartAnim, p: Pose): void {
  const [dx, , dz] = p.offset;
  for (const x of a.objs) {
    const at = motions.placed(x.base, x.pivot, p.turn, p.offset);
    x.o.position.set(...(p.tilt === 0 ? at : motions.tippedAt(at, [x.foot[0] + dx, x.foot[1] + dz], p.tilt)));
    x.o.rotation.z = x.baseTurn + p.turn;
    x.o.rotation.y = x.baseTilt + p.tilt;
  }
}

/** The latches, the lever and the fixings of a part as its motion has them now. */
function workLatches(a: PartAnim): void {
  const m = motions.motionFor(a.kind);
  latch.turnLatches(a.latches, motions.latchOpen(m, a.t, a.dir));
  latch.workAt(a.fixings ?? [], a.kind, a.dir === 'out' ? a.t : motions.motionSeconds(m) - a.t);
}

/** The objects back at their seat, as the motion found them. */
function seat(a: PartAnim): void {
  for (const x of a.objs) {
    x.o.position.set(x.base[0], x.base[1], x.base[2]);
    x.o.rotation.z = x.baseTurn;
    x.o.rotation.y = x.baseTilt;
  }
}

const some = (v: number | undefined): boolean => v !== undefined && v !== 0;

/** The box of the parts of a motion that turns or tips, in the world; null for a plain one, which needs none. */
function boxOf(objs: readonly Object3D[], m: motions.Motion): Box3 | null {
  if (!some(m.tilt) && !m.keys.some((x) => some(x.turn) || some(x.tilt))) {
    return null;
  }
  const box = new Box3();
  for (const o of objs) {
    o.updateWorldMatrix(true, true);
    box.expandByObject(o);
  }
  return box.isEmpty() ? null : box;
}

/** How solid the part is drawn now. One the player let go comes in from there, solid all the way (`drag/join.ts`). */
function show(a: PartAnim, m: motions.Motion): void {
  const join = a.dir === 'in' ? a.join : undefined;
  join?.(a.t);
  a.fade?.set(join ? 1 : motions.solidAt(m, a.t, a.dir));
}

/**
 * Start a motion on some objects of the machine `root` together, at its first pose (none: the time still passes, so a log reads right). The parts
 * turn about their common middle: they are built at the machine's origin, so their own origin is far off; only a motion that turns needs it.
 */
export function startMotion(root: Object3D, objs: readonly Object3D[], how: MotionStart): PartAnim {
  const { kind, dir, slot = '' } = how,
    m = motions.motionFor(kind),
    box = boxOf(objs, m);
  const list = objs.map((o) => {
    const local = (v: Vector3): Vector3 => o.parent?.worldToLocal(v) ?? v,
      mid = box ? local(box.getCenter(new Vector3())) : o.position,
      low = box ? local(box.min.clone()) : o.position;
    return {
      o,
      base: [o.position.x, o.position.y, o.position.z] as [number, number, number],
      baseTurn: o.rotation.z,
      baseTilt: o.rotation.y,
      pivot: [mid.x, mid.y] as [number, number],
      foot: [low.x, low.z] as [number, number],
    };
  });
  const along = latch.alongOf(root, objs),
    under = latch.underOf(root, kind, slot),
    // (a case shades its own inside: with no shadow its shroud and its drive cage stood white while it faded)
    fade = objs.length > 0 ? new PartFade([...objs, ...along], kind === 'case' ? 0 : undefined) : undefined;
  for (const o of [...along, ...under]) {
    o.visible = true;
  }
  const a: PartAnim = {
    objs: list,
    kind,
    dir,
    t: 0,
    // (a stick's socket latches and the CPU's lever swing with it: the ones of its own slot)
    latches: latch.latchesOf(root, kind, slot),
    fixings: latch.fixingsOf(root, objs, slot),
    along,
    under,
    done: how.done ?? ((): void => undefined),
    again: (way) => startMotion(root, objs, { kind, slot, dir: way }),
    ...(fade ? { fade } : {}),
  };
  pose(a, motions.poseAt(m, 0, dir));
  a.join = dir === 'in' ? joins.joinFrom(objs, slot) : undefined;
  show(a, m);
  workLatches(a);
  return a;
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
  for (const o of [...a.objs.map((x) => x.o), ...(a.along ?? [])]) {
    o.visible = seated;
  }
  for (const o of a.under ?? []) {
    o.visible = !seated;
  }
  latch.turnLatches(a.latches, seated ? 0 : 1);
  latch.workAt(a.fixings ?? [], a.kind, seated ? 0 : motions.motionSeconds(motions.motionFor(a.kind)));
  a.end?.(seated);
  a.fade?.end();
}

/** A motion turns back where it is now: a part on its way out goes in again, and the other way round. */
export function turnBack(a: PartAnim): void {
  const total = motions.motionSeconds(motions.motionFor(a.kind));
  a.t = Math.max(0, total - a.t);
  a.dir = a.dir === 'out' ? 'in' : 'out';
}

/**
 * The loop's hoses (`LoopHoses`) come off or go on: the compression rings, then the ends slide along their fittings, then the pair is carried on its
 * own weight (a live rope). They end hidden when they came off.
 */
export function startHoses(
  h: Pick<LoopHoses, 'root' | 'pose' | 'live' | 'stand'>,
  dir: Dir,
  done?: () => void,
): PartAnim {
  const m = motions.motionFor('hoses'),
    p = motions.poseAt(m, 0, dir),
    fade = new PartFade([h.root]);
  h.live();
  h.pose(p.slide, p.offset, 2);
  fade.set(motions.solidAt(m, 0, dir));
  return {
    objs: [],
    kind: 'hoses',
    dir,
    t: 0,
    latches: [],
    done: done ?? ((): void => undefined),
    again: (way) => startHoses(h, way),
    fade,
    drive: (q, steps) => {
      h.pose(q.slide, q.offset, steps);
    },
    end: (shown) => {
      h.stand(shown);
    },
  };
}

/**
 * One step of a motion, `dt` seconds on: the pose (a part that lands dips a little: `dipAt`), the fade, the latches and fixings, then its end
 * (`endMotion`). Gives the pose (its words say what happens now) and whether the motion has ended: the caller then drops it and calls its `done`.
 */
export function stepMotion(a: PartAnim, dt: number): { pose: Pose; ended: boolean } {
  const from = a.t;
  a.t += dt;
  const m = motions.motionFor(a.kind),
    p = motions.poseAt(m, a.t, a.dir),
    [dx, dy, dz] = a.dir === 'in' ? motions.dipAt(m, a.t) : [0, 0, 0],
    [x, y, z] = p.offset;
  pose(a, { ...p, offset: [x + dx, y + dy, z + dz] });
  a.drive?.(p, ropeSteps(dt));
  show(a, m);
  workLatches(a);
  if (!a.held) {
    for (const at of motions.touchesIn(m, a.dir, { from, to: a.t })) {
      contact({ what: 'part', kind: a.kind, at });
    }
  }
  if (a.held ? a.held() : a.t < motions.waySeconds(m, a.dir)) {
    return { pose: p, ended: false };
  }
  endMotion(a);
  return { pose: p, ended: true };
}
