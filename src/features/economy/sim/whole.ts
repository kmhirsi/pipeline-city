/* oxlint-disable import/max-dependencies -- a whole machine is sold: its parts, its rack, the prices of the shop and the last deal meet here */
// Selling a whole PC, a server or a rack (GAME.md "Selling a whole machine"): what the shop pays, and where the parts go. Plain functions, not `Game` methods.

import { MONITOR_ID } from '../../board/sim/deskmonitor';
import { DEEP_CHASSIS, SHORT_CHASSIS } from '../../board/sim/specs';
import { uplinkWorth } from '../../network/sim/uplink';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { InvItem } from '@/worker/game/internal';
import { staysWhy, takeOut, takeRackOut } from '@/worker/game/site/leave';
import type * as leave from '@/worker/game/site/leave';
import { GEAR, rackName } from '@/worker/game/site/racks';
import type * as racksTypes from '@/worker/game/site/racks';
import type { Result } from '@/worker/game/types';
import type { SnapWorth } from '@/worker/game/typesFleet';
import { SELL_RATE, sellValue, spareValue } from './economyCatalog';
import { RACK_OFFERS } from './machineOffers';

type Part = Omit<InvItem, 'id'>;

const sum = (all: readonly number[]): number => all.reduce((n, x) => n + x, 0);

/**
 * What a rack costs without its gear. The first half rack came nearly for nothing with its server, at the price for new customers (`rack1`): the shop
 * pays for its gear alone. Else a player could buy that offer and sell it in pieces for more, again and again.
 */
function framePrice({ id, kind }: racksTypes.Rack): number {
  const alone = RACK_OFFERS.find((o) => o.rack === kind && o.brings.rack === true && o.brings.chassis === undefined);
  return alone && id !== 'half' ? alone.price - sum((alone.brings.gear ?? []).map((x) => GEAR[x].price)) : 0;
}

/** What a server counts for without its parts, by its chassis. PLACEHOLDER PRICES: low, as most of what a server costs is in its parts. */
const CHASSIS_PRICE: Readonly<Partial<Record<number, number>>> = { [SHORT_CHASSIS]: 15_000, [DEEP_CHASSIS]: 40_000 };

/** The parts that can go to Parts: a burnt one and one that wears out are scrap, as when the player takes them out. */
const partsOf = ({ board, os }: Game): Part[] => [
  ...board.devices
    .filter((d) => d.id !== MONITOR_ID && d.burnt !== true && d.worn === undefined)
    .map(({ spec, condition }) => (condition === undefined ? { spec } : { spec, condition })),
  ...(os ? [{ spec: os.spec.id }] : []),
];

/** What the shop pays for a machine: its shell (the case with the board), and the parts in it. */
export function worthOf(g: Game): SnapWorth {
  const parts = partsOf(g),
    stays = staysWhy(g),
    { caseTier, tier, burnt } = g.board,
    pc = sellValue(`case${caseTier}`) + (burnt === true ? 0 : sellValue(`board${tier}`));
  return {
    shell: g.cost(g.kind === 'pc' ? pc : Math.floor((CHASSIS_PRICE[caseTier] ?? 0) * SELL_RATE)),
    parts: g.cost(sum(parts.map((p) => spareValue(p)))),
    count: parts.length,
    ...(stays === null ? {} : { stays }),
  };
}

/** What the shop pays for a rack and its gear, without its servers. */
export function rackWorth(g: Game, rack: racksTypes.Rack): number {
  const gear = rack.gear.map((x) => GEAR[x.kind].price + uplinkWorth(x));
  return g.cost(Math.floor((framePrice(rack) + sum(gear)) * SELL_RATE));
}

interface Sale {
  name: string;
  machines: readonly Game[];
  /** What is paid beside the machines. */
  frame: number;
  /** The parts go to Parts and are not sold. */
  keep: boolean;
  out: () => leave.Back;
}

/** Pays, keeps the parts if the player wants them, and remembers how it all comes back. */
function close(g: Game, { name, machines, frame, keep, out }: Sale): Result<{ money: number }> {
  const why = machines.map((m) => staysWhy(m)).find((x) => x !== null);
  if (why !== undefined) {
    return { ok: false, reason: why };
  }
  const worth = machines.map((m) => worthOf(m)),
    money = frame + sum(worth.map((w) => w.shell + (keep ? 0 : w.parts))),
    kept = keep ? machines.flatMap((m) => partsOf(m)) : [],
    back = out(),
    items = kept.map((p): InvItem => Object.assign(p, { id: `inv${g.nextInvId++}` }));
  g.inventory.push(...items);
  g.money += money;
  g.tradeBuy(name, -money);
  const { first } = g.biz;
  first.note('purchase', `sold ${name} for $${money}${keep ? ', without its parts' : ''}`);
  first.noteDeal({ kind: 'sell', name, money, items, whole: { back } });
  return { ok: true, money };
}

/** Sells a PC or a server, on or off, with all that is in it, or without its parts (`keep`): they go to Parts. */
export const sellMachine = (g: Game, keep: boolean): Result<{ money: number }> =>
  close(g, { name: g.name, machines: [g], frame: 0, keep, out: () => takeOut(g) });

/** Sells a rack with its gear and its servers. */
export function sellRack(biz: Business, id: racksTypes.RackId, keep: boolean): Result<{ money: number }> {
  const rack = biz.site.racks.stands.get(id),
    { first } = biz;
  if (!rack) {
    return { ok: false, reason: `there is no ${rackName(id)}` };
  }
  return close(first, {
    name: `the ${rackName(id)}`,
    machines: biz.machines.filter((m) => rack.gear.some((x) => x.machine === m.id)),
    frame: rackWorth(first, rack),
    keep,
    out: () => takeRackOut(biz, rack),
  });
}
