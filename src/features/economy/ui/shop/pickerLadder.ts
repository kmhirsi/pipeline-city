// The picker's upgrade ladder: one rung per tier of a kind, with what the player owns, can buy, or must wait for.

import { SITE_OFFERS, SMALL_SWITCH_OFFER } from '@/features/site/sim/siteOffers';
import type { InventorySnap, PurchaseSnap, Snapshot } from '@/worker/game/types';
import { fmtMoney } from '@/core/ui/logic';
import { isNextLevelLock, lockOf, lockTooltip, moreOffer } from '../progress/levelui';
import { atOnceOf, headOf } from './ladderHead';
import { filled } from './pickerBase';
import { boardId, caseId, catalogOf, sideOf, sideOfPart } from './pickerKinds';
import type * as kindTypes from './pickerKinds';
import { warnRungs } from './ladderWarnings';
import type { LadderStep, PickerAction, PickerKind, RungHead } from './pickerTypes';

type BuyState = 'ready' | 'poor' | 'blocked';
type Lock = NonNullable<LadderStep['lock']>;

/** A part the player has in place: its spec, and the device id for a fitted device ('' for a world object). */
interface Owned {
  spec: string;
  devId: string;
}

/** What every rung of one ladder reads. */
interface LadderCtx {
  s: Snapshot;
  kind: PickerKind;
  installed: Owned[];
  crate: InventorySnap[];
}

function installedOf(s: Snapshot, kind: PickerKind): Owned[] {
  if (kind === 'board') {
    return [{ spec: boardId(s.boardTier), devId: '' }];
  }
  if (kind === 'case') {
    return [{ spec: caseId(s.caseTier), devId: '' }];
  }
  if (kind === 'os') {
    return s.os ? [{ spec: s.os.spec, devId: '' }] : [];
  }
  if (kind === 'router') {
    return s.net.router ? [{ spec: s.net.router.id, devId: '' }] : [];
  }
  if (kind === 'room') {
    // (an item of the room leaves the offers once it is there; a small switch leaves them while it is of no use)
    return SITE_OFFERS.filter((o) => o !== SMALL_SWITCH_OFFER && !s.purchases.some((p) => p.id === o.id)).map((o) => ({
      spec: o.id,
      devId: '',
    }));
  }
  if (kind === 'isp') {
    return s.net.isp ? [{ spec: s.net.isp.id, devId: '' }] : [];
  }
  return s.devices.filter((d) => d.kind === kind).map((d) => ({ spec: d.spec, devId: d.id }));
}

/** A tier the shop offers (no level lock, not "later"): ready, too dear, or blocked by the hardware. */
function buyRung(s: Snapshot, rung: RungHead, p: PurchaseSnap): LadderStep {
  // Sandbox: nothing is unaffordable and prices read "free".
  const can = s.sandbox || p.affordable;
  let state: BuyState = can ? 'ready' : 'poor';
  if (filled(p.blocked)) {
    state = 'blocked';
  }
  return {
    ...rung,
    state,
    price: p.price,
    free: s.sandbox || undefined,
    reason: p.blocked ?? (can ? undefined : `Need ${fmtMoney(p.price - s.money)} more`),
  };
}

/** A rung the player level still locks. */
function levelRung(s: Snapshot, rung: RungHead, offer: { p: PurchaseSnap | undefined; lock: Lock }): LadderStep {
  const { p, lock } = offer;
  return {
    ...rung,
    state: 'level',
    price: p?.price,
    free: s.sandbox || undefined,
    lock,
    soon: isNextLevelLock(lock, s.level.level),
    reason: lockTooltip(lock, { blocked: p?.blocked, priceShort: p && !s.sandbox ? p.price - s.money : 0 }),
  };
}

/** Where a spare goes. One that the sim will not fit right now says why (memory minimum, free capacity, no slot). */
function spareReason(s: Snapshot, id: string, inv: InventorySnap): string {
  if (inv.installable) {
    return 'In Parts: drag it onto its socket';
  }
  // (at a PC no server part fits: that is no fault, and you can buy more of them)
  return sideOf(s) === 'pc' && sideOfPart(id) === 'server'
    ? 'In Parts: open a server to fit it'
    : (inv.reason ?? 'Nothing to fit it to right now');
}

/** One rung: installed, a spare in the inventory, level-locked, later, or for sale. */
function rungFor(c: LadderCtx, id: string): LadderStep {
  const { s } = c;
  const p = s.purchases.find((x) => x.id === id);
  const rung = { ...headOf(c.kind, id, p), ...atOnceOf(s, id) };
  const all = c.installed.filter((x) => x.spec === id);
  const [inst] = all;
  const copies = c.crate.filter((x) => x.spec === id);
  // The player level comes first: before money, hardware and "later".
  const lock = lockOf(s, id, p);
  const spares = copies.length > 0 ? copies.length : undefined;
  const more = p && p.later !== true ? moreOffer(s, p, lock) : undefined;
  if (inst) {
    return { ...rung, state: 'installed', devId: inst.devId || undefined, fitted: all.length, spares, more };
  }
  const [inv] = copies;
  if (inv) {
    return { ...rung, state: 'crate', invId: inv.id, reason: spareReason(s, id, inv), spares, more };
  }
  if (lock) {
    return levelRung(s, rung, { p, lock });
  }
  if (p?.later === true) {
    return { ...rung, state: 'locked', reason: p.description ?? 'Not available yet' };
  }
  return p ? buyRung(s, rung, p) : { ...rung, state: 'locked', reason: 'Not available yet' };
}

/**
 * The ladder for a kind: installed and inventory rungs, then each tier the shop sells (ready, poor, blocked, level). Every tier is
 * for sale whatever you own, and a tile you own carries a `more` offer (buy another: a spare, a downgrade, a second machine).
 * `side`: the parts of a PC or those of a server; absent, of the machine in view.
 */
export function ladderFor(s: Snapshot, kind: PickerKind, side: kindTypes.ShopSide = sideOf(s)): LadderStep[] {
  const c: LadderCtx = {
    s,
    kind,
    installed: installedOf(s, kind),
    crate: kind === 'isp' ? [] : s.inventory.filter((i) => i.kind === kind),
  };
  const out = catalogOf(kind, side).map((id) => rungFor(c, id));
  warnRungs(s, kind, out);
  return out;
}

/** A higher tier is a step up. A processor with several cores wants more jobs at once too, and one with a single core also takes a dual core of its own tier. */
function isUp(r: LadderStep, fitted: LadderStep): boolean {
  const { atOnce: from = 1 } = fitted,
    { atOnce: to = 1 } = r;
  return from > 1 ? r.tier > fitted.tier && to > from : r.tier > fitted.tier || (r.tier === fitted.tier && to > 1);
}

/**
 * The next step up from the fitted part (`isUp`): a spare you own (the lowest), else the lowest-tier rung
 * (a buy, a poor or blocked rung, or a later tier). Undefined when nothing is better than the fitted part.
 * With nothing fitted (an empty socket) every rung is "up".
 */
export function nextUpgrade(ladder: LadderStep[]): LadderStep | undefined {
  const fitted = ladder.find((r) => r.state === 'installed');
  const above = ladder
    .filter((r) => r.state !== 'installed' && (!fitted || isUp(r, fitted)))
    .toSorted((a, b) => a.tier - b.tier);
  return above.find((r) => r.state === 'crate') ?? above[0];
}

/** Where the next part for a place is: on the shelf, else in the Shop. `dead`: the burnt part, which wants the same one again. (Nothing better to have: no button.) */
export function moreActions(ladder: LadderStep[], at: { empty: boolean; dead?: string | null }): PickerAction[] {
  const next = nextUpgrade(ladder),
    dead = at.dead ?? null,
    primary = at.empty || dead !== null;
  if (ladder.some((r) => r.state === 'crate') && (primary || next?.state === 'crate')) {
    return [{ id: 'parts', label: 'Open Parts', primary }];
  }
  const specId = dead ?? next?.specId;
  if (specId === undefined) {
    return [];
  }
  const label = dead === null ? 'See a better one' : 'Buy a new one';
  return [{ id: 'shop', specId, label: at.empty ? 'Buy one' : label, primary }];
}
