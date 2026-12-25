// The parts that go in and come out of the machine in the game move as on the Build my PC stage (`partmotion.ts`). The parts that go play their way
// out on the machine as it stands; the machine then follows the snapshot (`follow.ts`: a patch, or a new machine); the parts that came play their
// way in. Only a change of a few parts plays (a fit, a removal, a swap): a save loaded or a preset changes many parts at once, and shows at once.
import type { Object3D } from 'three';
import { linked } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import type { Board } from '@/features/board/sim/board';
import { endMotion, stepMotion, turnBack } from '../partmotion';
import type * as partmotionTypes from '../partmotion';
import { few } from './change';
import type * as changeTypes from './change';
import type * as partstepsTypes from './partsteps';
import { inPhase, outPhase, putBack, seatAside } from './phases';
import type * as phasesTypes from './phases';
import { turnsOut, undone } from './turnback';

type PartAnim = partmotionTypes.PartAnim;
type Program = compileTypes.Program;
type Change = changeTypes.Change;
type Phase = phasesTypes.Phase;
type Step = phasesTypes.Step;
export type Host = phasesTypes.Host;

/** Starts linking the programs a phase's objects draw with, the see-through ones too (`PartFade`): its first motion waits for them, so a fade holds no frame. */
export type Link = (objs: readonly Object3D[]) => Program[];

/** The parts that move on the game's machine. */
export interface Moves {
  /** The motions that play now, and the ones that wait their turn. */
  anims: PartAnim[];
  queue: Step[];
  /** The seconds since the last of them started. */
  since: number;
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
  /** The words of the motion that plays (its pose's: "Lift the stick out of its socket"); Build my PC's stage shows them. */
  label: string;
  /** The plug hand for the cables of a part that moves, on a machine (the game's: `reel.ts`). None: a Build my PC job plays its cables itself. */
  reel: Reel | null;
  /** The hands' pace now: quicker while they take a chain of cables out or in (`reel.ts`); else 1. */
  pace: number;
  /** Another change waits for the parts that move now: they end their way quickly (`RUSH`). */
  rush: boolean;
}

/** How many times faster a part ends its way when another change waits for it. */
const RUSH = 3;

/** The plug hand on the machine `m` (`CableHand`). */
export type Reel = (m: Host) => partstepsTypes.CableHand;

export const newMoves = (): Moves => ({
  anims: [],
  queue: [],
  since: 0,
  wait: null,
  left: [],
  on: null,
  outKey: '',
  next: null,
  label: '',
  reel: null,
  pace: 1,
  rush: false,
});

/** Does a part move now, or wait its turn to? */
export const moving = (mv: Moves): boolean => mv.anims.length > 0 || mv.queue.length > 0;

/** Does the next step start now: none plays, or it plays beside the one before it, or that one started long enough ago (`Step`)? */
function due(mv: Moves): boolean {
  const [next] = mv.queue;
  if (!next) {
    return false;
  }
  return mv.anims.length === 0 || next.beside === true || (next.after !== undefined && mv.since >= next.after);
}

/** The next motion in turn starts when none plays (the programs it waits for have linked, and the side panel is out of its way). */
function advance(mv: Moves): void {
  if (mv.wait && !linked(mv.wait)) {
    return;
  }
  mv.wait = null;
  if (mv.on?.doorClear === false) {
    return;
  }
  while (due(mv)) {
    const step = mv.queue.shift();
    if (step) {
      mv.anims.push(step());
      mv.since = 0;
    }
  }
}

/**
 * A phase begins on the machine: its objects draw in full detail while they move (no stand-in draws a part at its seat), and its first motion
 * starts. The game's phases and each step of a Build my PC job both play through here (`buildstage/motion.ts`).
 */
export function begin(mv: Moves, m: Host, phase: Phase): void {
  mv.on = m;
  mv.queue = phase.steps;
  mv.wait = phase.wait ?? null;
  m.holdDetail(phase.objs);
  advance(mv);
}

/**
 * Every motion ends now: a part on its way in stands at its seat, a part on its way out is gone; the ones that waited their turn too. Gives the
 * motions of the phase that was cut short, with the ones out that had ended before.
 */
export function finish(mv: Moves): PartAnim[] {
  const cut = [...mv.left, ...mv.anims];
  for (const a of mv.anims) {
    endMotion(a);
  }
  for (const step of mv.queue) {
    const a = step();
    endMotion(a);
    cut.push(a);
  }
  mv.anims = [];
  mv.queue = [];
  mv.left = [];
  mv.wait = null;
  mv.rush = false;
  mv.on?.holdDetail([]);
  mv.on = null;
  return cut;
}

/** The snapshot is the shown machine's own again while its parts play their way out (a change undone at once): they turn back to their seat (`undone`). */
export function callOff(mv: Moves): void {
  if (mv.outKey === '') {
    return;
  }
  Object.assign(mv, undone(mv.anims, mv.left), { left: [], outKey: '', rush: false });
  if (!moving(mv)) {
    mv.on?.holdDetail([]);
    mv.on = null;
  }
}

/**
 * A change comes while parts move on the machine `m`. A part on its way in that it takes out again turns back; any other motion ends its way
 * first, quickly. False: nothing moves, or the change is too big to play.
 */
function busy(mv: Moves, m: Host, at: { key: string; change: Change }): boolean {
  if (!moving(mv) || mv.on !== m || !few(at.change)) {
    return false;
  }
  const back = mv.outKey === '' ? turnsOut(mv.anims, m.root, at.change) : null;
  if (back) {
    turnBack(back);
    mv.queue = [];
    mv.outKey = at.key;
  } else {
    mv.rush = true;
  }
  return true;
}

/**
 * The machine `m` is to follow a snapshot of the key `at.key`. True: the parts that go play their way out first, and the machine stands as it is
 * (the frame asks again when they are out: `stepMoves`). False: none go, they are out by now, or the change is too big to play: the machine
 * follows now. A snapshot of another key waits while the parts that move end their way, quickly (`busy`); what stays after all then stands at its
 * seat again (`putBack`). The parts stand at their seat until their see-through programs have linked.
 */
export function leave(mv: Moves, m: Host, at: { key: string; change: Change; board: Board; link: Link }): boolean {
  const same = mv.outKey === at.key;
  if ((same && moving(mv)) || busy(mv, m, at)) {
    return true;
  }
  const waited = mv.outKey !== '';
  const cut = finish(mv);
  mv.outKey = '';
  if (waited) {
    (same ? seatAside : putBack)(m, cut, at);
  }
  if ((same && waited) || at.change.gone.length === 0 || !few(at.change)) {
    return false;
  }
  const phase = outPhase(m, at.change, { board: at.board, hand: mv.reel?.(m) });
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
  // (the cables the hand took back are gone with their part: none stays held out of sight)
  const hand = mv.reel?.(m);
  hand?.hold([]);
  if (!few(at.change)) {
    return;
  }
  const phase = inPhase(m, at.change, { board: at.board, hand });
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
 * One frame of the parts that move: each motion a step on, then the next in turn. True, once: the parts on their way out are all out, or a change
 * waited for the parts that moved, and the machine is to follow the snapshot now (`rebuild`).
 */
export function stepMoves(mv: Moves, dt: number): boolean {
  if (!moving(mv)) {
    return false;
  }
  const on: PartAnim[] = [],
    { rush } = mv;
  if (rush) {
    mv.pace = Math.max(mv.pace, RUSH);
  }
  const step = rush ? dt * RUSH : dt;
  mv.since += step;
  for (const a of mv.anims) {
    const { pose, ended } = stepMotion(a, step);
    mv.label = pose.label;
    if (!ended) {
      on.push(a);
      continue;
    }
    // (a part that left for a snapshot stands hidden until the machine follows it; a step of a job goes on at its `done`)
    if (a.dir === 'out' && mv.outKey !== '') {
      mv.left.push(a);
    }
    a.done();
  }
  mv.anims = on;
  advance(mv);
  if (moving(mv)) {
    return false;
  }
  mv.rush = false;
  mv.pace = 1;
  if (mv.outKey !== '') {
    return true;
  }
  mv.on?.holdDetail([]);
  mv.on = null;
  return rush;
}
