// The steps of the game's parts that go out or come in (`partplay.ts`): each part in turn, a radiator with its fans as one piece, and the cables
// that go with a part (a supply's leads): the plug hand takes each back into its hole before the part goes and runs it out after the part is in,
// as a Build my PC job does (`CableHand`); one with no rig lifts off and comes down with the stage's motion for a cable (`motionFor('cable')`).
import type { Object3D } from 'three';
import { findById } from '@/core/render/three/pick';
import type { Board } from '@/features/board/sim/board';
import { cablesLost } from '@/features/board/sim/cables';
import type { DeviceSnap } from '@/worker/game/types';
import type { LoopHoses } from '../cooler3d';
import { alongOf } from '../partlatch';
import { assemblyOf, motionOf, partObject, startHoses, startMotion } from '../partmotion';
import type * as partmotionTypes from '../partmotion';
import { inOrder } from './change';

type PartAnim = partmotionTypes.PartAnim;
type Dir = partmotionTypes.Dir;

/**
 * What starts a motion. `beside`: it starts with the one before it, not after it. `after`: it starts this long (s) after the one before it started,
 * while that one still plays.
 */
export type Step = (() => PartAnim) & { beside?: boolean; after?: number };

/** Some motions in turn (each starts when the one before has ended), and the objects they move. */
export interface Steps {
  steps: Step[];
  objs: Object3D[];
}

/** What covers a part (a power supply's shroud cover), and its motion: off before the part goes, on after it came. `first`: it comes off before the part comes. */
export interface Cover {
  o: Object3D;
  step: () => PartAnim;
  first?: () => PartAnim;
}

/**
 * The plug hand on the machine that plays (`PlugHand`, `reel.ts`): it takes a cable back into its hole (a plugged one is pulled out first) and
 * runs it out again, as a Build my PC job does (`buildstage/panel.ts`). A cable with no rig (`has`) moves with the lift of `motionFor('cable')`.
 */
export interface CableHand {
  has: (id: string) => boolean;
  /** Is its plug in its socket? */
  plugged: (id: string) => boolean;
  /** Pull its plug out and let it lie. */
  pull: (id: string) => Promise<unknown>;
  /** Pull its plug out if it is in, and take the cable back; run the cable out and push its plug home (`pace`: how many times quicker, one of a chain). */
  out: (id: string, pace: number) => Promise<unknown>;
  in: (id: string, pace: number) => Promise<unknown>;
  /** A step is cut short: the hand lets go. */
  stop: () => void;
  /** Keep these cables out of sight until the hand runs them out (`Machine3D.holdBack`), or show them again as they stand. */
  hold: (ids: string[]) => void;
  free: (ids: string[]) => void;
}

/** The speed of the steps in the way in a chain of more than two, and of a plug pulled in one on top of it (the same small motion each time). */
export const QUICK = 2.5,
  CABLE_QUICK = 1.8;
/** The next cable of a part starts this long after the last one (s): its plug is about half out by then. */
const NEXT_CABLE_S = 0.18;
/** The last cable of a long chain (a big supply has more than ten) starts at this time at the latest (s): they start closer together. */
const CHAIN_S = 0.45;
/** How many times quicker the hands move the cables of a chain, and of a long one (more than `LONG` cables). */
const CHAIN = 1.6,
  CHAIN_LONG = 2.4,
  LONG = 4;

/** How long after the last one each cable of a chain of `n` starts (s). */
export const nextCable = (n: number): number => Math.min(NEXT_CABLE_S, CHAIN_S / Math.max(1, n - 1));
/** The pace of the hands in a chain of `n` cables. */
export const chainPace = (n: number): number => {
  if (n < 2) {
    return 1;
  }
  return n > LONG ? CHAIN_LONG : CHAIN;
};

/**
 * What a covered supply's steps wait for, as the time since the step before them began (s; `motion/shell-parts.ts` has their keys). Out: the last
 * cable is nearly in its hole when the cover's thumbscrews are undone, and gone when the cover lifts; the supply's rear screws come out as the cover
 * leaves. In: the supply comes as the cover fades, the cover comes back as the supply is slid home, and the cables run out as it is screwed on.
 */
const SUPPLY = { out: { cover: 0.35, part: 0.3 }, in: { part: 0.85, cover: 0.9, cables: 0.4 } } as const;

/** How the steps play: the way, the board they play on (out: as it stood with the parts; in: as it stands with them), and the hand for the cables. */
interface How {
  dir: Dir;
  board: Board;
  hand?: CableHand | null | undefined;
  /** What covers the parts (a power supply's shroud cover) and its motion: off right before the parts go, on right after they are in. */
  cover?: Cover | null;
  /** The loop's hoses, when they move with the parts: off before the parts and their cables, on right after the parts. */
  hoses?: Pick<LoopHoses, 'root' | 'pose' | 'live' | 'stand' | 'objs'> | null | undefined;
}

/** What a phase of the game's parts plays on: the board, and the hand for its cables (`partplay.ts`). */
export type On = Omit<How, 'dir' | 'cover' | 'hoses'>;

/**
 * A step the hand plays on the cable `id` (`act`): it lasts until the hand is done (`held`), and moves no object itself. Cut short, the hand lets
 * go; a cable taken back shows again when its part stays after all (a change called off).
 */
const handStep =
  (hand: CableHand, { id, dir }: { id: string; dir: Dir }, act: () => Promise<unknown>): (() => PartAnim) =>
  () => {
    let busy = true;
    const play = async (): Promise<void> => {
      try {
        await act();
      } finally {
        busy = false;
      }
    };
    void play();
    const end = (shown: boolean): void => {
      if (busy) {
        hand.stop();
      }
      if (shown) {
        hand.free([id]);
      }
    };
    return { objs: [], kind: 'cable', dir, t: 0, latches: [], done: (): void => undefined, held: () => busy, end };
  };

/** A step that shows its objects and starts their motion. */
const stepOf =
  (root: Object3D, objs: Object3D[], how: partmotionTypes.MotionStart): (() => PartAnim) =>
  () => {
    for (const o of objs) {
      o.visible = true;
    }
    return startMotion(root, objs, how);
  };

/** The hand's steps on the cables `ids` of the parts that move: each cable is taken back or run out whole, and the next one starts soon after it. */
function reelSteps(hand: CableHand, ids: readonly string[], dir: Dir): Step[] {
  const pace = chainPace(ids.length),
    after = nextCable(ids.length);
  return ids.map((id, i) => {
    const step = handStep(hand, { id, dir }, async () => hand[dir](id, pace));
    return i > 0 ? Object.assign(step, { after }) : step;
  });
}

/** The supply's mains cord: it is behind the case, so nothing in front waits for it. */
const MAINS = 'pcmains';

/** The hand's steps on the mains cord: `beside` the cover's, and the `last` of the phase. */
interface Mains {
  beside: Step[];
  last: Step[];
}

/** Out, its plug comes out as the cover does, and the hand takes the cord back as the supply leaves. In, the hand runs it out as the last of the cables. */
function mainsSteps(hand: CableHand, dir: Dir): Mains {
  const step = (act: () => Promise<unknown>): Step => handStep(hand, { id: MAINS, dir }, act);
  if (dir === 'in') {
    return {
      beside: [],
      last: [
        Object.assign(
          step(async () => hand.in(MAINS, CHAIN)),
          { after: NEXT_CABLE_S },
        ),
      ],
    };
  }
  const pull = step(async () => hand.pull(MAINS)),
    reel = step(async () => hand.out(MAINS, 1));
  return {
    beside: hand.plugged(MAINS) ? [Object.assign(pull, { beside: true })] : [],
    last: [Object.assign(reel, { beside: true })],
  };
}

/**
 * The cables that exist only with the parts `devs` (`cablesLost`, on the board that has them), as steps: the hand's, then the lifts. One that is
 * not built (a desk cable of the room) or that stands hidden on its way out has none. The mains cord of a covered supply has steps of its own.
 */
export function cableSteps(
  root: Object3D,
  devs: readonly DeviceSnap[],
  { dir, board, hand, cover }: How,
): Steps & Mains {
  const out: Steps & Mains = { steps: [], objs: [], beside: [], last: [] },
    reeled: string[] = [];
  for (const id of new Set(devs.flatMap((d) => cablesLost(board, d.id)))) {
    const o = findById(root, `cable.${id}`);
    if (!o || (dir === 'out' && !o.visible)) {
      continue;
    }
    if (hand?.has(id) === true) {
      reeled.push(id);
    } else {
      out.objs.push(o);
      out.steps.push(stepOf(root, [o], { kind: 'cable', dir }));
    }
  }
  if (!hand) {
    return out;
  }
  const apart = Boolean(cover) && reeled.includes(MAINS),
    inside = apart ? reeled.filter((id) => id !== MAINS) : reeled;
  if (apart) {
    Object.assign(out, mainsSteps(hand, dir));
  }
  if (dir === 'in') {
    // (a cable the hand runs out stands out of sight until its turn)
    hand.hold(reeled);
  }
  out.steps.unshift(...reelSteps(hand, inside, dir));
  return out;
}

/** The parts themselves, one after the other; a radiator with the fans on it moves as one piece. */
function ownSteps(root: Object3D, devs: readonly DeviceSnap[], { dir, board }: How): Steps & { devs: DeviceSnap[] } {
  const found = devs.flatMap((d) => {
    const o = d.kind === 'display' ? null : partObject(root, d.id, d.kind);
    return o && (dir === 'in' || o.visible) ? [{ d, o }] : [];
  });
  const parts = found.map((x) => x.o),
    moved = found.map((x) => x.d),
    // (a drive's cables fade and hide with it, so they wait out of sight and draw in full detail as it does)
    objs = [...parts, ...alongOf(root, parts)],
    rad = found.length > 1 ? found.find((x) => x.d.kind === 'radiator')?.d : undefined;
  if (rad && found.every((x) => x.d.kind === 'radiator' || x.d.kind === 'fan')) {
    return { steps: [stepOf(root, parts, { kind: assemblyOf(rad.slot), dir })], objs, devs: moved };
  }
  const steps = found.map(({ d, o }) =>
    stepOf(root, [o], { kind: motionOf(d.kind, d.slot, board), dir, slot: d.slot }),
  );
  return { steps, objs, devs: moved };
}

/** The loop's hoses, with the motion the stage plays (`startHoses`). None: they do not move, or a way out before this one took them off already. */
function hoseSteps(h: How['hoses'], dir: Dir): Steps {
  return !h || (dir === 'out' && h.objs[0]?.visible === false)
    ? { steps: [], objs: [] }
    : { steps: [() => startHoses(h, dir)], objs: h.objs };
}

/** The first of these steps starts `after` seconds after the step before it, while that one still plays. */
function early({ steps, objs }: Steps, after: number | undefined): Steps {
  const [first, ...rest] = steps;
  return first && after !== undefined ? { steps: [Object.assign(first, { after }), ...rest], objs } : { steps, objs };
}

/**
 * The parts `devs` of the machine under `root` go out or come in. A part that is not built in the machine (the monitor is the room's) or that
 * stands hidden on its way out (it left already) has no step. The cables of the parts that move go out before them and come in after them, with
 * the parts' cover between the two (`How.cover`; none comes off when no part goes). A loop's hoses come off first of all, and go on right after
 * the parts, before the cables, as in a Build my PC job. A covered supply's steps overlap (`SUPPLY`).
 */
export function partSteps(root: Object3D, devs: readonly DeviceSnap[], how: How): Steps {
  const own = ownSteps(root, inOrder(how.board, devs, how.dir), how),
    cables = cableSteps(root, own.devs, how),
    moves = how.dir === 'in' || own.steps.length > 0,
    cover = moves ? how.cover : null,
    between: Steps = cover ? { steps: [cover.step, ...cables.beside], objs: [cover.o] } : { steps: [], objs: [] },
    first: Steps = { steps: cover?.first ? [cover.first] : [], objs: [] },
    hoses = hoseSteps(moves ? how.hoses : null, how.dir),
    last: Steps = { steps: cables.last, objs: [] },
    { out, in: into } = SUPPLY,
    lap = <T>(s: T): T | undefined => (cover ? s : undefined),
    order =
      how.dir === 'out'
        ? [hoses, cables, early(between, lap(out.cover)), early(own, lap(out.part)), last]
        : [
            first,
            early(own, cover?.first ? into.part : undefined),
            hoses,
            early(between, lap(into.cover)),
            early(cables, lap(into.cables)),
            last,
          ];
  return { steps: order.flatMap((x) => x.steps), objs: order.flatMap((x) => x.objs) };
}
