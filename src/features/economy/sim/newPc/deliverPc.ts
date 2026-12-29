// A PC that the shop brings (GAME.md "The second PC"): what the player has not in Parts is bought, and all of it is built in, or lies in Parts for the player's own hands.
import type { BuildLayout } from '../../../board/sim/buildspecs';
import { caseMounts } from '../../../board/sim/specs';
import type { CopyPlan } from '../copyPlan';
import type { Game } from '@/worker/game/game';
import { fitParts } from './fitAll';

interface Order {
  plan: CopyPlan;
  layout: BuildLayout;
  /** The player builds it: only the fans of the case are in. */
  hand?: boolean;
  /** Its name, when it is not the next free one. */
  name?: string;
}

/** The case and the board of Parts go into the machine itself: they are no parts to fit. */
function takeShell(g: Game, { plan: { lines }, layout: { caseTier, boardTier } }: Order): void {
  for (const { spec, fromParts } of lines) {
    if (fromParts > 0 && (spec === `case${caseTier}` || spec === `board${boardTier}`)) {
      const item = g.inventory.findLast((i) => i.spec === spec);
      g.inventory = g.inventory.filter((i) => i !== item);
    }
  }
}

/** The fans that hang in the case itself: a radiator takes those of its own side. */
function caseFans({ caseTier, parts }: BuildLayout): BuildLayout['parts'] {
  const side = parts.find((p) => p.slot.startsWith('rad-'))?.slot.slice('rad-'.length),
    mounts = new Set<string>(caseMounts(caseTier).filter((m) => side === undefined || !m.startsWith(side)));
  return parts.filter((p) => mounts.has(p.slot));
}

/** Pays for it and brings it: off, in Parts until it gets a place. Gives the PC, and how many parts did not go in. */
export function deliverPc(g: Game, order: Order): { made: Game; left: number } {
  const { plan, layout, hand = false, name } = order,
    { caseTier, boardTier } = layout;
  g.money -= plan.total;
  g.progress.firstPurchase = true;
  const made = g.addPc({ caseTier, boardTier });
  made.name = name ?? made.name;
  g.tradeBuy(made.name, plan.total);
  g.note('purchase', `bought ${made.name} ${g.priceText(plan.total)}`);
  takeShell(g, order);
  for (const { spec, buy } of plan.lines) {
    if (spec !== `case${caseTier}` && spec !== `board${boardTier}`) {
      for (let i = 0; i < buy; i++) {
        g.shelveSpec(spec);
      }
    }
  }
  return { made, left: fitParts(made, hand ? { ...layout, parts: caseFans(layout) } : layout) };
}
