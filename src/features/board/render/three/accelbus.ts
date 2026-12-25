// Which bus of a graphics card or an AI card a route of the die's plan runs on (the copper's lit runs, `accelcopper.ts`): the host link (`pcie` on a GPU, `host` on an AI card: the slot's receive lines) or the card
// memory (`dram`, `cardmem`: the memory bus), and which way. Pure: the die's views tell the board's live layer the hops they send packets along (`GpuView.onTraffic`), this reads them.
import type { GpuSnap } from '@/worker/game/types';

/** A hop of a route: a link between two blocks, run against its direction or with it. */
export interface BusHop {
  link: { from: string; to: string };
  reverse: boolean;
}
export type Bus = 'host' | 'mem';

const HOST = new Set(['pcie', 'host']),
  MEM = new Set(['dram', 'cardmem']);

/** The graphics cards the host copies words into (`in`) or out of (`out`) now, each with the way its buses run: the copy the motherboard's trace shows (`armCards`). */
export const copiesOf = (cards: readonly Pick<GpuSnap, 'slot' | 'phase'>[] = []): Map<string, Map<Bus, 1 | -1>> =>
  new Map(
    cards
      .filter((g) => g.phase === 'in' || g.phase === 'out')
      .map((g) => {
        const way = g.phase === 'in' ? 1 : -1;
        return [
          g.slot,
          new Map([
            ['host', way],
            ['mem', way],
          ]),
        ];
      }),
  );

/**
 * The buses a route crosses, each with its way: `host` 1 inward (from the fingers to the die), `mem` 1 toward the memory die. A link that leaves a host block runs inward, one that reaches a memory block runs
 * toward the memory; a hop run `reverse` the other way.
 */
export function busesOf(hops: readonly BusHop[]): Map<Bus, 1 | -1> {
  const out = new Map<Bus, 1 | -1>();
  for (const h of hops) {
    const flip = h.reverse ? -1 : 1,
      back = h.reverse ? 1 : -1;
    if (HOST.has(h.link.from)) {
      out.set('host', flip);
    } else if (HOST.has(h.link.to)) {
      out.set('host', back);
    }
    if (MEM.has(h.link.to)) {
      out.set('mem', flip);
    } else if (MEM.has(h.link.from)) {
      out.set('mem', back);
    }
  }
  return out;
}
