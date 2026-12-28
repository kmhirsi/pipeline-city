// How a whole machine that was just bought goes back to the shop (`undoDeal`): what came with it, and whether it is still as it came.
import type { Game } from '@/worker/game/game';
import type { InvItem } from '@/worker/game/internal';
import { staysWhy, takeOut, takeRackOut } from '@/worker/game/site/leave';
import type { Deal } from './deals';

/** A machine in one line: while it stays the same, nothing was done to it. */
const partsText = ({ board, os }: Game): string =>
  [board.caseTier, board.tier, os?.spec.id, ...board.devices.map((d) => `${d.slot}=${d.spec}`)].join(' ');

type Bought<T> = Pick<Deal, 'items'> & { result: T; whole: NonNullable<Deal['whole']> | null };

/** Runs `buy`, and gives what came into Parts with it, and how the machines and racks that came go back; `whole` is null when none came. */
export function watchBuy<T>(g: Game, buy: () => T): Bought<T> {
  const { biz } = g,
    { machines, site } = biz,
    parts: readonly InvItem[] = [...g.inventory],
    were = new Set(machines),
    stood = new Set(site.racks.list),
    { focus } = biz,
    result = buy();
  const items = g.inventory.filter((i) => !parts.includes(i)),
    used = parts.filter((i) => !g.inventory.includes(i)),
    made = machines.filter((m) => !were.has(m)).map((m) => ({ m, text: partsText(m) })),
    racks = site.racks.list.filter((r) => !stood.has(r)).map((r) => ({ r, gear: r.gear.length }));
  if (made.length === 0 && racks.length === 0) {
    return { result, items, whole: null };
  }
  return {
    result,
    items,
    whole: {
      open: () =>
        made.every(({ m, text }) => machines.includes(m) && partsText(m) === text && staysWhy(m) === null) &&
        racks.every(({ r, gear }) => site.racks.stands.get(r.id) === r && r.gear.length === gear),
      back: () => {
        for (const { r } of racks) {
          takeRackOut(biz, r);
        }
        for (const { m } of made) {
          if (machines.includes(m)) {
            takeOut(m);
          }
        }
        g.inventory.push(...used);
        if (biz.machine(focus)) {
          biz.focus = focus;
        }
      },
    },
  };
}
