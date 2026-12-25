// The parts that go in and come out of the machine in the game move as on the Build my PC stage (`partmotion.ts`). The parts that go play their way
// out on the machine as it stands; the machine then follows the snapshot (`follow.ts`: a patch, or a new machine); the parts that came play their
// way in. Only a change of a few parts plays (a fit, a removal, a swap): a save loaded or a preset changes many parts at once, and shows at once.
import type { Object3D } from 'three';
import { linked } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import type { Board } from '@/features/board/sim/board';
import type { DeviceSnap } from '@/worker/game/types';
import { keyOf } from '../machine/keys';
import {
  coverOf,
  coverOff,
  endMotion,
  motionOf,
  partObject,
  readySocket,
  startMotion,
  stepMotion,
} from '../partmotion';
import type * as partmotionTypes from '../partmotion';

type PartAnim = partmotionTypes.PartAnim;
type Program = compileTypes.Program;

/** The most parts a change may move and still play: a swap, or a radiator with its fans. */
const MOVES_MAX = 4;

/** The parts that went and came between the machine shown and a snapshot. */
export interface Change {
  gone: DeviceSnap[];
  came: DeviceSnap[];
}

/** The machine the parts move on, as their motions need it (`Machine3D`): its root, and its hold of full detail on what moves. */
export interface Host {
  readonly root: Object3D;
  holdDetail: (held: readonly Object3D[]) => void;
  /** False while the side panel is still in a part's way (`Machine3D.doorClear`): the next motion waits, as a step of a Build my PC job does (`door`). */
  readonly doorClear?: boolean;
}

/** One motion that waits its turn: what starts it. */
type Step = () => PartAnim;

/** Starts linking the programs a phase's objects draw with, the see-through ones too (`PartFade`): its first motion waits for them, so a fade holds no frame. */
export type Link = (objs: readonly Object3D[]) => Program[];

/** A phase's motions in turn, the objects they move (held in full detail meanwhile), and the programs its first motion waits for (`Link`). */
interface Phase {
  steps: Step[];
  objs: Object3D[];
  wait?: Program[] | null;
}

/** The parts that move on the game's machine. */
export interface Moves {
  /** The motions that play now, and the ones that wait their turn. */
  anims: PartAnim[];
  queue: Step[];
  /** The programs the first motion waits for (`Link`: a part that came stands hidden meanwhile, a part that goes stands at its seat), or null. */
  wait: Program[] | null;
  /** The motions out that have ended: their parts stand hidden until the machine follows the snapshot (`callOff` puts them back). */
  left: PartAnim[];
  /** The machine they play on. */
  on: Host | null;
  /** The key (`machineKey`) of the snapshot the parts on their way out leave for: the machine follows it once they are out. '': none leave. */
  outKey: string;
  /** A new machine whose programs still link, with the change it shows: its parts play their way in when it takes the old one's place (`landed`). */
  next: { m: Host; change: Change; board: Board } | null;
}

export const newMoves = (): Moves => ({ anims: [], queue: [], wait: null, left: [], on: null, outKey: '', next: null });

/** Does a part move now, or wait its turn to? */
export const moving = (mv: Moves): boolean => mv.anims.length > 0 || mv.queue.length > 0;

/** The parts that went and came between the parts a machine shows and a snapshot's (by spec and socket, as the machine's key). */
export function changeOf(shown: readonly DeviceSnap[], next: readonly DeviceSnap[]): Change {
  const was = new Set(shown.map((d) => keyOf(d))),
    is = new Set(next.map((d) => keyOf(d)));
  return { gone: shown.filter((d) => !is.has(keyOf(d))), came: next.filter((d) => !was.has(keyOf(d))) };
}

/** The sim's board for some fitted parts, as a part's motion reads it (`motionOf`: the radiator's mounts, a loop's pump). */
export const boardOf = (devs: readonly DeviceSnap[], at: { boardTier: number; caseTier: number }): Board => ({
  tier: at.boardTier,
  caseTier: at.caseTier,
  nextId: 0,
  devices: devs.map((d) => ({ id: d.id, spec: d.spec, slot: d.slot })),
});

/** Do the changes fit a motion: a few parts at most? */
export const few = ({ gone, came }: Change): boolean => gone.length + came.length <= MOVES_MAX;

const isPsu = (d: DeviceSnap): boolean => d.kind === 'psu';

/**
 * The parts `devs` of the machine go out or come in, one after the other; a radiator with the fans on it moves as one piece. A part that is not
 * built in the machine (the monitor is the room's) or that stands hidden on its way out (it left already) has no step.
 */
function partSteps(m: Host, devs: readonly DeviceSnap[], how: { dir: partmotionTypes.Dir; board: Board }): Phase {
  const { dir, board } = how;
  const found = devs.flatMap((d) => {
    const o = d.kind === 'display' ? null : partObject(m.root, d.id, d.kind);
    return o && (dir === 'in' || o.visible) ? [{ d, o }] : [];
  });
  const objs = found.map((x) => x.o),
    withRad = found.length > 1 && found.some((x) => x.d.kind === 'radiator');
  if (withRad && found.every((x) => x.d.kind === 'radiator' || x.d.kind === 'fan')) {
    const step = (): PartAnim => {
      for (const o of objs) {
        o.visible = true;
      }
      return startMotion(m.root, objs, { kind: 'assembly', dir });
    };
    return { steps: [step], objs };
  }
  const steps = found.map(({ d, o }) => (): PartAnim => {
    o.visible = true;
    return startMotion(m.root, [o], { kind: motionOf(d.kind, d.slot, board), dir, slot: d.slot });
  });
  return { steps, objs };
}

/** The way out: a power supply's shroud cover comes off first, then each part. */
function outPhase(m: Host, gone: readonly DeviceSnap[], board: Board): Phase {
  const { steps, objs } = partSteps(m, gone, { dir: 'out', board });
  const cover = steps.length > 0 && gone.some((d) => isPsu(d)) ? coverOf(m.root, 'psu') : null;
  if (!cover) {
    return { steps, objs };
  }
  const first = (): PartAnim => startMotion(m.root, [cover], { kind: 'shroud', dir: 'out' });
  return { steps: [first, ...steps], objs: [...objs, cover] };
}

/**
 * The way in: the parts stand hidden until their turn, their sockets ready for them (the latches open); a power supply goes in with its shroud's
 * cover held off, which then goes back on. After a supply that only went, the cover (built again in its place) comes back.
 */
function inPhase(m: Host, { gone, came }: Change, board: Board): Phase {
  const { steps, objs } = partSteps(m, came, { dir: 'in', board });
  for (const o of objs) {
    o.visible = false;
  }
  for (const d of steps.length > 0 ? came : []) {
    readySocket(m.root, motionOf(d.kind, d.slot, board), d.slot);
  }
  const psuIn = steps.length > 0 && came.some((d) => isPsu(d));
  const cover = psuIn || gone.some((d) => isPsu(d)) ? coverOf(m.root, 'psu') : null;
  if (!cover) {
    return { steps, objs };
  }
  const back = psuIn ? coverOff(cover) : null;
  const last = (): PartAnim => {
    back?.();
    return startMotion(m.root, [cover], { kind: 'shroud', dir: 'in' });
  };
  return { steps: [...steps, last], objs: [...objs, cover] };
}

/** The next motion in turn starts when none plays (the programs it waits for have linked, and the side panel is out of its way). */
function advance(mv: Moves): void {
  if (mv.wait && !linked(mv.wait)) {
    return;
  }
  mv.wait = null;
  if (mv.anims.length === 0 && mv.on?.doorClear !== false) {
    const next = mv.queue.shift();
    if (next) {
      mv.anims.push(next());
    }
  }
}

/** A phase begins on the machine: its objects draw in full detail while they move (no stand-in draws a part at its seat), and its first motion starts. */
function begin(mv: Moves, m: Host, phase: Phase): void {
  mv.on = m;
  mv.queue = phase.steps;
  mv.wait = phase.wait ?? null;
  m.holdDetail(phase.objs);
  advance(mv);
}

/** Every motion ends now: a part on its way in stands at its seat, a part on its way out is gone; the ones that waited their turn too. */
export function finish(mv: Moves): void {
  for (const a of mv.anims) {
    endMotion(a);
  }
  for (const step of mv.queue) {
    endMotion(step());
  }
  mv.anims = [];
  mv.queue = [];
  mv.left = [];
  mv.wait = null;
  mv.on?.holdDetail([]);
  mv.on = null;
}

/** The snapshot is the shown machine's own again while its parts play their way out (a change undone at once): they stand at their seat again. */
export function callOff(mv: Moves): void {
  if (mv.outKey === '') {
    return;
  }
  for (const a of [...mv.left, ...mv.anims]) {
    endMotion(a, true);
  }
  mv.anims = [];
  mv.queue = [];
  mv.left = [];
  mv.outKey = '';
  mv.on?.holdDetail([]);
  mv.on = null;
}

/**
 * The machine `m` is to follow a snapshot of the key `at.key`. True: the parts that go play their way out first, and the machine stands as it is
 * (the frame asks again when they are out: `stepMoves`). False: none go, they are out by now, or the change is too big to play: the machine
 * follows now. A snapshot of another key cuts the way out short. The parts stand at their seat until their see-through programs have linked.
 */
export function leave(mv: Moves, m: Host, at: { key: string; change: Change; board: Board; link: Link }): boolean {
  const same = mv.outKey === at.key;
  if (same && moving(mv)) {
    return true;
  }
  const waited = mv.outKey !== '';
  finish(mv);
  mv.outKey = '';
  if ((same && waited) || at.change.gone.length === 0 || !few(at.change)) {
    return false;
  }
  const phase = outPhase(m, at.change.gone, at.board);
  if (phase.steps.length === 0) {
    return false;
  }
  mv.outKey = at.key;
  begin(mv, m, { ...phase, wait: at.link(phase.objs) });
  return true;
}

/**
 * The machine `m` stands for the snapshot now: the parts that came play their way in on it (`link`: the programs of a patch's new parts; they
 * stand hidden until those have linked. A new machine linked its own before it came). The motions of the machine before it end.
 */
export function arrive(mv: Moves, m: Host, at: { change: Change; board: Board; link?: Link }): void {
  finish(mv);
  mv.outKey = '';
  if (!few(at.change)) {
    return;
  }
  const phase = inPhase(m, at.change, at.board);
  if (phase.steps.length > 0) {
    begin(mv, m, { ...phase, wait: at.link?.(phase.objs) ?? null });
  }
}

/**
 * A new machine takes the old one's place (call it before the old one goes, `install`): the old one's motions end, and the parts the new one
 * came with play their way in.
 */
export function landed(mv: Moves, m: Host): void {
  const n = mv.next;
  mv.next = null;
  if (n?.m === m) {
    arrive(mv, m, n);
  } else {
    finish(mv);
    mv.outKey = '';
  }
}

/**
 * One frame of the parts that move: each motion a step on, then the next in turn. True, once: the parts on their way out are all out, and the
 * machine is to follow the snapshot now (`rebuild`).
 */
export function stepMoves(mv: Moves, dt: number): boolean {
  if (!moving(mv)) {
    return false;
  }
  const on: PartAnim[] = [];
  for (const a of mv.anims) {
    if (!stepMotion(a, dt).ended) {
      on.push(a);
    } else if (a.dir === 'out') {
      mv.left.push(a);
    }
  }
  mv.anims = on;
  advance(mv);
  if (moving(mv)) {
    return false;
  }
  if (mv.outKey !== '') {
    return true;
  }
  mv.on?.holdDetail([]);
  mv.on = null;
  return false;
}
