// What a new step moves by itself so that the player sees its thing: the camera flies to it, or the shelf brings its part into the row (useGuidance.ts).

import { useEffect } from 'preact/hooks';
import { dragging } from '@/app/interaction';
import { flyTo } from './anchor';
import { flightTarget, isInView } from './guidanceTargets';
import { reducedMotion } from './motion';

/** The page takes the new step first (ms). */
const SETTLE_MS = 350;

/** The camera goes to a world object; at once for a player who asked for less motion. */
export const flyGently = (world: string): void => {
  flyTo(world, { smooth: !reducedMotion() });
};

/** Fly to the new step's target when it is not already comfortably visible. */
export function useFlight(active: boolean, targets: string[]): void {
  const key = targets.join('|');
  useEffect(() => {
    const world = active ? flightTarget(targets) : undefined;
    const t =
      world === undefined || dragging.peek() || isInView(world)
        ? undefined
        : setTimeout(() => {
            flyGently(world);
          }, SETTLE_MS);
    return () => {
      clearTimeout(t);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `targets` is derived from `key`: only a change of the ids flies again
  }, [active, key]);
}

/** Moves the row of the open shelf until the part's tile is in it. Nothing moves when it is there already. */
function showTile(target: string): void {
  const tile = document.querySelector(`[data-inv~="${CSS.escape(target.slice(4))}"]`),
    row = tile?.closest('.inv-groups');
  if (!tile || !row) {
    return;
  }
  const a = tile.getBoundingClientRect(),
    b = row.getBoundingClientRect();
  if (a.left < b.left || a.right > b.right) {
    row.scrollBy({
      left: a.left + a.width / 2 - b.left - b.width / 2,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }
}

/** The part a step asks for can lie past the end of the row (a server's drive, behind the parts of the PCs). Once for each part, never under a drag. */
export function useTileInView(active: boolean, targets: string[]): void {
  const tile = active ? targets.find((t) => t.startsWith('inv:')) : undefined;
  useEffect(() => {
    const t =
      tile === undefined
        ? undefined
        : setTimeout(() => {
            if (!dragging.peek()) {
              showTile(tile);
            }
          }, SETTLE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [tile]);
}
