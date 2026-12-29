// Puts the parts of a list into a machine, from Parts, as the player's hand does.
import type { BuildLayout } from '../../../board/sim/buildspecs';
import type { Game } from '@/worker/game/game';

/** Fits a part of this spec from the shelf, the last one that came: a new part before a used one. */
export function fitSpec(g: Game, spec: string, slot?: string): boolean {
  const item = g.inventory.findLast((i) => i.spec === spec);
  return item !== undefined && g.install(item.id, slot).ok;
}

/** The parts, each in its slot. A part can need another one first (a cooler its processor), so it goes round until nothing more goes in. Gives how many stay out. */
export function fitParts(g: Game, { boardTier, parts }: BuildLayout): number {
  if (g.board.tier !== boardTier) {
    fitSpec(g, `board${boardTier}`);
  }
  let left = [...parts],
    before = 0;
  do {
    before = left.length;
    left = left.filter((p) => !fitSpec(g, p.spec, p.slot));
  } while (left.length > 0 && left.length < before);
  return left.length;
}
