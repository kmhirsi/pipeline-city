// What changes between the machine shown and a snapshot (`partplay.ts`): the parts that went and came, what stands in their way, when a liquid
// loop's hoses move with them, and in what order the parts move (the removal graph's, `sim/removal.ts`, as on the Build my PC stage).
import type { Board } from '@/features/board/sim/board';
import { buildGraph, devNode, hasLoop, isPump, removalPlanAll, underHoses } from '@/features/board/sim/removal';
import type { DeviceSnap } from '@/worker/game/types';
import { keyOf } from '../machine/keys';
import type * as partmotionTypes from '../partmotion';

/** The most parts a change may move and still play: a swap, or a radiator with its fans. */
const MOVES_MAX = 4;

/** The parts that went and came between the machine shown and a snapshot. */
export interface Change {
  gone: DeviceSnap[];
  came: DeviceSnap[];
  /** The parts that stay but stand in the way: they come out before the ones that go, and go back after the ones that came. */
  aside?: DeviceSnap[];
}

/** What stays in the way: the cooler that stands on a CPU that is swapped. */
function inTheWay(shown: readonly DeviceSnap[], { gone, came }: Change): DeviceSnap[] {
  const swapped = gone.some((d) => d.kind === 'cpu') && came.some((d) => d.kind === 'cpu');
  return swapped ? shown.filter((d) => d.kind === 'cooler' && !gone.includes(d)) : [];
}

/** The parts that went and came between the parts a machine shows and a snapshot's (by spec and socket, as the machine's key). */
export function changeOf(shown: readonly DeviceSnap[], next: readonly DeviceSnap[]): Change {
  const was = new Set(shown.map((d) => keyOf(d))),
    is = new Set(next.map((d) => keyOf(d)));
  const change: Change = {
    gone: shown.filter((d) => !is.has(keyOf(d))),
    came: next.filter((d) => !was.has(keyOf(d))),
  };
  const aside = inTheWay(shown, change);
  return aside.length > 0 ? { ...change, aside } : change;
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

/** The parts that move out, and the parts that move in: the ones in the way both times. */
export const movesOut = ({ gone, aside = [] }: Change): DeviceSnap[] => [...gone, ...aside];
export const movesIn = ({ came, aside = [] }: Change): DeviceSnap[] => [...came, ...aside];

/** Do the loop's hoses come off for the parts that go (`board`: as it stood with them)? */
export const hosesGo = (change: Change, board: Board): boolean =>
  hasLoop(board) && movesOut(change).some((d) => underHoses(d));

/** Do the loop's hoses go on after the parts that came (`board`: as it stands with them): they came off, or the parts that came made the loop? */
export const hosesCome = (change: Change, board: Board): boolean =>
  hasLoop(board) &&
  (movesOut(change).some((d) => underHoses(d)) || change.came.some((d) => isPump(d) || d.kind === 'radiator'));

/** The parts in the order they move: out, each after what covers it; in, the other way round. Parts that do not cover each other keep their order. */
export function inOrder(board: Board, devs: readonly DeviceSnap[], dir: partmotionTypes.Dir): DeviceSnap[] {
  if (devs.length < 2) {
    return [...devs];
  }
  const asked = dir === 'out' ? devs : devs.toReversed(),
    plan = removalPlanAll(
      buildGraph(board, {}),
      asked.map((d) => devNode(d.id)),
    );
  const out = asked.toSorted((a, b) => plan.indexOf(devNode(a.id)) - plan.indexOf(devNode(b.id)));
  return dir === 'out' ? out : out.toReversed();
}
