// Game feature: one order that sets a machine up after a new drive or OS: the parts go in, the OS goes on its drive and each drive gets its use, in one restart
// (../OS.md "Set up in one restart"). Every export is a `Game` method (see game.ts).
import { isServer } from '@/features/board/sim';
import { swapMustWait, waitsFor } from '@/features/board/sim/game/swapHelp';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { applySetUp, boardWith, setUpBlock } from './setupApply';
import { joined } from './setupOrder';
import type * as orders from './setupOrder';

/** Why these parts cannot go in, or null. */
function partBlock(g: Game, parts: readonly orders.SetUpPart[]): string | null {
  const ids = new Set(parts.map((p) => p.invId)),
    places = parts.map((p) => p.slotId),
    others = g.pendingSwaps.filter((p) => !ids.has(p.invId));
  if (new Set(places).size < places.length || others.some((p) => places.includes(p.slotId))) {
    return 'another part already waits for this place';
  }
  return parts.some((p) => g.biz.machines.some((m) => m !== g && waitsFor(m, p.invId)))
    ? 'this part is waiting to be fitted in another machine'
    : null;
}

/** Buys what the order needs and gives the parts, or the reason that stopped it. */
function bought(g: Game, buy: readonly orders.SetUpBuy[]): orders.SetUpPart[] | string {
  const parts: orders.SetUpPart[] = [];
  for (const { id, slotId } of buy) {
    const r = g.purchase(id);
    if (!r.ok) {
      return r.reason;
    }
    parts.push({ invId: r.invId, slotId });
  }
  return parts;
}

/** Why the whole ask cannot be done, or null: asked with the parts that are still to buy. */
function askBlock(g: Game, { order, parts = [], buy = [] }: orders.SetUpAsk): string | null {
  const why = partBlock(g, parts);
  if (why !== null) {
    return why;
  }
  const other = order.os?.invId ?? null;
  if (other !== null && g.biz.machines.some((m) => m !== g && waitsFor(m, other))) {
    return 'this OS is waiting to be set up in another machine';
  }
  const ids = new Set(parts.map((p) => p.invId)),
    waiting = g.pendingSwaps.filter((p) => !ids.has(p.invId)),
    board = boardWith(g, [...waiting, ...parts], buy);
  return typeof board === 'string' ? board : setUpBlock(g, order, board);
}

/** A server that runs takes drives as it is: only an OS, or a part that is no hot-swap part, needs it off. */
function runsOn(g: Game, order: orders.SetUpOrder, parts: readonly orders.SetUpPart[]): boolean {
  const specs = parts.map((p) => g.inventory.find((i) => i.id === p.invId)?.spec ?? '');
  return g.powered && isServer(g.board) && order.os === undefined && specs.every((id) => g.fitsLive(id));
}

function live(g: Game, order: orders.SetUpOrder, parts: readonly orders.SetUpPart[]): Result<{ pending: boolean }> {
  for (const { invId, slotId } of parts) {
    const r = g.install(invId, slotId);
    if (!r.ok) {
      return r;
    }
  }
  g.formatBlank();
  const [why] = applySetUp(g, order);
  return why === undefined ? { ok: true, pending: false } : { ok: false, reason: why };
}

/**
 * Does the order with its parts. It joins what waits already, and all of it happens in one restart: after the jobs at work (`pending`), or at once with `now`,
 * with no such job, or on a machine that is off (it stays off).
 */
export function setUp(this: Game, ask: orders.SetUpAsk): Result<{ pending: boolean }> {
  const why = askBlock(this, ask);
  if (why !== null) {
    return { ok: false, reason: why };
  }
  const more = bought(this, ask.buy ?? []);
  if (typeof more === 'string') {
    return { ok: false, reason: more };
  }
  const { order } = ask,
    parts = [...(ask.parts ?? []), ...more];
  if (runsOn(this, order, parts)) {
    return live(this, order, parts);
  }
  const ids = new Set(parts.map((p) => p.invId));
  this.pendingSwaps = [
    ...this.pendingSwaps.filter((p) => !ids.has(p.invId)),
    ...parts.map(({ invId, slotId }) => ({ invId, slotId, plug: true })),
  ];
  this.setUpWaits = joined(this.setUpWaits, order);
  if (ask.now !== true && swapMustWait(this)) {
    this.note('install', 'the machine is set up as soon as the job is done');
    return { ok: true, pending: true };
  }
  const r = this.hurrySwap();
  return r.ok ? { ok: true, pending: false } : r;
}
