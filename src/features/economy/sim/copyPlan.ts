// What a new machine takes and costs (GAME.md "A copy of a machine", "The second PC"): a PC from its parts and the delivery, or a bare server from the shop; then each part
// that neither comes with it nor lies in Parts.
// Pure. The sim checks a sale with it and the page shows it, so the price on the screen is the price that is paid.

import { usd } from '@/core/sim/usd';
import { CASE_TIERS, SERVER_BOARD } from '../../board/sim/specs';
import type { BuildLayout } from '../../board/sim/buildspecs';
import type { PurchaseSnap } from '@/worker/game/types';
import { sellValue } from './economyCatalog';
import { DELIVERY, RACK_OFFERS, SECOND_PC, specsOf } from './machineOffers';

/** One kind of part of the copy. */
export interface CopyLine {
  spec: string;
  name: string;
  /** How many the copy has. Those that do not come with the machine come from Parts, and the rest are bought. */
  count: number;
  fromParts: number;
  buy: number;
  /** What the bought ones cost together. */
  price: number;
  /** The level that sells it, while the player is below it and one must be bought. */
  locked: number | null;
}

export interface CopyPlan {
  /** What the shop sells the machine as; null: it sells none now. */
  offer: PurchaseSnap | null;
  /** What is paid beside the parts: the delivery of a PC, or a bare server. */
  base: number;
  lines: CopyLine[];
  /** The parts of a server's kit that the copy has no use for: the shop takes them back, for what "Sell" gives. */
  back: { specs: string[]; value: number };
  /** What is paid: `base` and the bought parts, less what goes back. */
  total: number;
  /** Why it cannot be bought now, or null. */
  why: string | null;
}

interface Stock {
  layout: BuildLayout;
  /** All that the shop sells now (`Snapshot.purchases`). */
  purchases: readonly PurchaseSnap[];
  /** The specs of the free parts in Parts. */
  parts: readonly string[];
  money: number;
}

interface Bare {
  id: string;
  /** What comes with it. */
  brings: readonly string[];
}

/** The offer of the shop that a machine with this board comes from. A second rack is no part of it: only a server for a rack that stands. */
function bareFor({ boardTier, caseTier }: BuildLayout): Bare | null {
  if (boardTier < SERVER_BOARD) {
    return { id: SECOND_PC.id, brings: [] };
  }
  const offer = RACK_OFFERS.find((o) => o.brings.chassis === caseTier && o.brings.rack !== true);
  return offer ? { id: offer.id, brings: [`case${caseTier}`, `board${SERVER_BOARD}`, ...offer.kit] } : null;
}

const countOf = (list: readonly string[], spec: string): number => list.filter((x) => x === spec).length;

interface LineStock {
  brings: readonly string[];
  parts: readonly string[];
  sale: PurchaseSnap | undefined;
}

function lineOf(spec: string, count: number, { brings, parts, sale }: LineStock): CopyLine {
  const missing = Math.max(0, count - countOf(brings, spec)),
    fromParts = Math.min(missing, countOf(parts, spec)),
    buy = missing - fromParts;
  return {
    spec,
    name: sale?.name ?? spec,
    count,
    fromParts,
    buy,
    price: buy * (sale?.price ?? 0),
    locked: buy > 0 ? (sale?.locked?.level ?? null) : null,
  };
}

/** What comes with the machine and is not in the copy. In the sandbox all is free, and nothing is paid for it. */
function backOf(brings: readonly string[], specs: readonly string[], free: boolean): CopyPlan['back'] {
  const over = [...new Set(brings)].flatMap((spec) =>
    Array.from({ length: Math.max(0, countOf(brings, spec) - countOf(specs, spec)) }, () => spec),
  );
  return { specs: over, value: free ? 0 : over.reduce((sum, spec) => sum + sellValue(spec), 0) };
}

/** Why the shop does not sell the bare machine now, or null. */
function noMachine({ boardTier, caseTier }: BuildLayout, offer: PurchaseSnap | undefined): string | null {
  if (offer === undefined) {
    return boardTier < SERVER_BOARD
      ? 'the room has no place for one more PC'
      : 'no rack stands here for one more server';
  }
  if (offer.locked) {
    return `${offer.name} is for sale from level ${offer.locked.level}`;
  }
  return offer.maxCase !== undefined && caseTier > offer.maxCase
    ? `no free place takes a ${CASE_TIERS[caseTier]?.name ?? 'case of this size'}`
    : (offer.blocked ?? null);
}

function lockWords(lines: readonly CopyLine[]): string | null {
  const [first, ...more] = lines.filter((l) => l.locked !== null);
  return first === undefined
    ? null
    : `${first.name} is for sale from level ${first.locked}${more.length > 0 ? ` (and ${more.length} more locked)` : ''}`;
}

export function planCopy({ layout, purchases, parts, money }: Stock): CopyPlan {
  const bare = bareFor(layout),
    offer = purchases.find((p) => p.id === bare?.id),
    specs = specsOf(layout),
    all = [...new Set(specs)].map((spec) => {
      const sale = purchases.find((p) => p.id === spec),
        line = lineOf(spec, countOf(specs, spec), { brings: bare?.brings ?? [], parts, sale });
      return { line, sold: sale !== undefined };
    }),
    // (the chassis of a server is not sold alone: it comes with the server, and needs no line)
    lines = all.filter(({ line, sold }) => sold || line.buy > 0).map(({ line }) => line),
    missing = all.find(({ line, sold }) => !sold && line.buy > 0)?.line,
    back = backOf(bare?.brings ?? [], specs, offer?.price === 0),
    delivery = offer?.price === 0 ? 0 : DELIVERY,
    base = offer?.id === SECOND_PC.id ? delivery : (offer?.price ?? 0),
    total = base + lines.reduce((sum, l) => sum + l.price, 0) - back.value,
    poor = money < total ? `it costs ${usd(total)}, and you have ${usd(money)}` : null,
    notSold = missing ? `the shop does not sell ${missing.name}` : null;
  return {
    offer: offer ?? null,
    base,
    lines,
    back,
    total,
    why: noMachine(layout, offer) ?? notSold ?? lockWords(lines) ?? poor,
  };
}
