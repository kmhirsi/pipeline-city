// On a board that says so (`sharesCards`), two cards of one kind share the jobs (src/features/gpu/ACCEL.md "Two cards"): a job is written for one card, and its seed says which. The choice keeps no state, so a
// job that is made again after a load, or on its way through the network, gets the same card.

import { BOARD_TIERS, cardPowered, deviceSpec } from '..';
import type * as boardSimTypes from '..';
import { GPU_PORTS } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';

export interface ShareCard {
  dev: boardSimTypes.InstalledDevice;
  /** Its place on the bus: the number of its PCIe slot. */
  port: number;
  /** How much work it does in a second, against the other cards of its kind. */
  pace: number;
}

function paceOf(dev: boardSimTypes.InstalledDevice): number {
  const spec = deviceSpec(dev);
  if (spec.kind === 'gpu') {
    return (spec.gpu?.lanes ?? 0) * (spec.clock?.base ?? 0);
  }
  return spec.kind === 'npu' ? (spec.npu?.grid ?? 0) ** 2 * (spec.clock?.base ?? 0) : 0;
}

/** The cards of a kind that get jobs now: on the bus, with their power lead. On a board where cards do not share, only the first one that is not burnt. */
export function cardsAt(g: Game, kind: 'gpu' | 'npu'): ShareCard[] {
  const whole = g.board.devices.filter((d) => d.burnt !== true && deviceSpec(d).kind === kind),
    shares = BOARD_TIERS[g.board.tier]?.sharesCards === true;
  return (shares ? whole : whole.slice(0, 1))
    .map((dev) => ({ dev, port: GPU_PORTS.indexOf(dev.slot), pace: paceOf(dev) }))
    .filter((c) => c.port >= 0 && c.pace > 0 && cardPowered(g.board, g.cables, c.dev));
}

/** A seed as an even number from 0 to 1: neighbours land far apart. */
const spread = (seed: number): number => (Math.imul(seed ^ (seed >>> 15), 0x9e_37_79_b1) >>> 0) / 2 ** 32;

/** The card for a job: each one gets a share of the jobs as large as its share of the pace. One card gets them all. */
export function cardFor(cards: readonly ShareCard[], seed: number): ShareCard | undefined {
  let at = spread(seed) * cards.reduce((sum, c) => sum + c.pace, 0);
  return (
    cards.find((c) => {
      at -= c.pace;
      return at < 0;
    }) ?? cards.at(-1)
  );
}
