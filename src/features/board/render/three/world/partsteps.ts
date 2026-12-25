// The steps of the game's parts that go out or come in (`partplay.ts`): each part in turn, a radiator with its fans as one piece, and the cables
// that go with a part (a supply's leads): the plug hand takes each back into its hole before the part goes and runs it out after the part is in,
// as a Build my PC job does (`CableHand`); one with no rig lifts off and comes down with the stage's motion for a cable (`motionFor('cable')`).
import type { Object3D } from 'three';
import { findById } from '@/core/render/three/pick';
import type { Board } from '@/features/board/sim/board';
import { cablesLost } from '@/features/board/sim/cables';
import type { DeviceSnap } from '@/worker/game/types';
import { motionOf, partObject, startMotion } from '../partmotion';
import type * as partmotionTypes from '../partmotion';

type PartAnim = partmotionTypes.PartAnim;
type Dir = partmotionTypes.Dir;

/** Some motions in turn (each starts when the one before has ended), and the objects they move. */
export interface Steps {
  steps: (() => PartAnim)[];
  objs: Object3D[];
}

/**
 * The plug hand on the machine that plays (`PlugHand`, `reel.ts`): it takes a cable back into its hole (a plugged one is pulled out first) and
 * runs it out again, as a Build my PC job does (`buildstage/panel.ts`). A cable with no rig (`has`) moves with the lift of `motionFor('cable')`.
 */
export interface CableHand {
  has: (id: string) => boolean;
  /** Is its plug in its socket? */
  plugged: (id: string) => boolean;
  /** Pull its plug out and let it lie (`quick`: one of a long chain). */
  pull: (id: string, quick: boolean) => Promise<unknown>;
  out: (id: string) => Promise<unknown>;
  in: (id: string) => Promise<unknown>;
  /** A step is cut short: the hand lets go. */
  stop: () => void;
  /** Keep these cables out of sight until the hand runs them out (`Machine3D.holdBack`), or show them again as they stand. */
  hold: (ids: string[]) => void;
  free: (ids: string[]) => void;
}

/** The speed of the steps in the way in a chain of more than two, and of a plug pulled in one on top of it (the same small motion each time). */
export const QUICK = 2.5,
  CABLE_QUICK = 1.8;

/** How the steps play: the way, the board they play on (out: as it stood with the parts; in: as it stands with them), and the hand for the cables. */
interface How {
  dir: Dir;
  board: Board;
  hand?: CableHand | null | undefined;
  /** What covers the parts (a power supply's shroud cover) and its motion: off right before the parts go, on right after they are in. */
  cover?: { o: Object3D; step: () => PartAnim } | null;
}

/** What a phase of the game's parts plays on: the board, and the hand for its cables (`partplay.ts`). */
export type On = Omit<How, 'dir' | 'cover'>;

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

/** The hand's steps on the cables `ids` of parts that go: every plug comes out, then each cable is taken back (as in a Build my PC job). */
function reelOut(hand: CableHand, ids: readonly string[]): Steps['steps'] {
  const plugs = ids.filter((id) => hand.plugged(id)),
    // (the part itself is one more step of the chain)
    quick = plugs.length + 1 > 2;
  return [
    ...plugs.map((id) => handStep(hand, { id, dir: 'out' }, async () => hand.pull(id, quick))),
    ...ids.map((id) => handStep(hand, { id, dir: 'out' }, async () => hand.out(id))),
  ];
}

/**
 * The cables that exist only with the parts `devs` (`cablesLost`, on the board that has them), as steps: the hand's, then the lifts. One that is
 * not built (a desk cable of the room) or that stands hidden on its way out has none.
 */
export function cableSteps(root: Object3D, devs: readonly DeviceSnap[], { dir, board, hand }: How): Steps {
  const out: Steps = { steps: [], objs: [] },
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
  if (dir === 'out') {
    out.steps.unshift(...reelOut(hand, reeled));
    return out;
  }
  // (a cable the hand runs out stands out of sight until its turn)
  hand.hold(reeled);
  out.steps.unshift(...reeled.map((id) => handStep(hand, { id, dir }, async () => hand.in(id))));
  return out;
}

/** The parts themselves, one after the other; a radiator with the fans on it moves as one piece. */
function ownSteps(root: Object3D, devs: readonly DeviceSnap[], { dir, board }: How): Steps & { devs: DeviceSnap[] } {
  const found = devs.flatMap((d) => {
    const o = d.kind === 'display' ? null : partObject(root, d.id, d.kind);
    return o && (dir === 'in' || o.visible) ? [{ d, o }] : [];
  });
  const objs = found.map((x) => x.o),
    moved = found.map((x) => x.d),
    withRad = found.length > 1 && found.some((x) => x.d.kind === 'radiator');
  if (withRad && found.every((x) => x.d.kind === 'radiator' || x.d.kind === 'fan')) {
    return { steps: [stepOf(root, objs, { kind: 'assembly', dir })], objs, devs: moved };
  }
  const steps = found.map(({ d, o }) =>
    stepOf(root, [o], { kind: motionOf(d.kind, d.slot, board), dir, slot: d.slot }),
  );
  return { steps, objs, devs: moved };
}

/**
 * The parts `devs` of the machine under `root` go out or come in. A part that is not built in the machine (the monitor is the room's) or that
 * stands hidden on its way out (it left already) has no step. The cables of the parts that move go out before them and come in after them, with
 * the parts' cover between the two (`How.cover`; none comes off when no part goes).
 */
export function partSteps(root: Object3D, devs: readonly DeviceSnap[], how: How): Steps {
  const own = ownSteps(root, devs, how),
    cables = cableSteps(root, own.devs, how),
    cover = how.dir === 'in' || own.steps.length > 0 ? (how.cover ?? null) : null,
    between: Steps = cover ? { steps: [cover.step], objs: [cover.o] } : { steps: [], objs: [] },
    order = how.dir === 'out' ? [cables, between, own] : [own, between, cables];
  return { steps: order.flatMap((x) => x.steps), objs: order.flatMap((x) => x.objs) };
}
